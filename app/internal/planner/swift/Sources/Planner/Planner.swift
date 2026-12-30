import EventKit
import Foundation

func makePlanner() throws -> any Planner { Books() }

/// Calendar and Reminders through EventKit. One change at a time.
actor Store {
    let store = EKEventStore()
    static let hour: TimeInterval = 3600

    func ask() async -> Access {
        for kind in [EKEntityType.event, .reminder] where Store.access(kind) == .unasked {
            // A refusal is no error here: the state says it.
            if #available(macOS 14, *) {
                _ = try? await (kind == .event ? store.requestFullAccessToEvents() : store.requestFullAccessToReminders())
            } else {
                _ = try? await store.requestAccess(to: kind)
            }
        }
        store.reset()
        return Store.access()
    }

    static func access(_ kind: EKEntityType) -> Access {
        switch EKEventStore.authorizationStatus(for: kind) {
        case .notDetermined: return .unasked
        case .authorized: return .granted
        case .restricted, .denied: return .denied
        default:
            // On macOS 14 and later; adding alone cannot find an entry again.
            if #available(macOS 14, *), EKEventStore.authorizationStatus(for: kind) == .fullAccess { return .granted }
            return .denied
        }
    }

    /// The worse of the two.
    static func access() -> Access {
        let all = [access(.event), access(.reminder)]
        return all.contains(.unasked) ? .unasked : all.contains(.denied) ? .denied : .granted
    }

    func put(_ e: Entry) async throws -> String {
        guard Store.access() == .granted else { throw PlannerError.denied }
        store.refreshSourcesIfNecessary()
        if let old = e.old {
            guard let item = await find(old, list: e.list), await untouched(item, old) else { throw PlannerError.hands }
            if old.day.isEmpty == e.day.isEmpty {
                fill(item, e)
                return try save(item)
            }
            // From a day to an hour, or back: it moves to the other app.
            let ref = try await add(e)
            try delete(item)
            return ref
        }
        return try await add(e)
    }

    func remove(_ e: Entry) async throws {
        guard Store.access() == .granted else { throw PlannerError.denied }
        // Never written, or written and the word of it was lost.
        let old = e.old ?? Written(ref: "", title: e.title, start: e.start, day: e.day)
        guard let item = await find(old, list: e.list) else { return }
        guard await untouched(item, old) else { throw PlannerError.hands }
        try delete(item)
    }

    func still(_ e: Entry) async throws {
        guard Store.access() == .granted else { throw PlannerError.denied }
        store.refreshSourcesIfNecessary()
        guard let old = e.old, let item = await find(old, list: e.list), exact(item, old, e) else { throw PlannerError.hands }
    }

    func take(_ e: Entry) async throws {
        guard Store.access() == .granted else { throw PlannerError.denied }
        store.refreshSourcesIfNecessary()
        guard let old = e.old, let item = await find(old, list: e.list) else { return }
        guard exact(item, old, e) else { throw PlannerError.hands }
        try delete(item)
    }

    /// Not those only this Mac has, birthdays, our own, or where the user's own entries go.
    func shelves() throws -> [Shelf] {
        guard Store.access(.event) == .granted else { throw PlannerError.denied }
        store.refreshSourcesIfNecessary()
        let usual = store.defaultCalendarForNewEvents?.calendarIdentifier
        return store.calendars(for: .event).filter {
            [.calDAV, .exchange, .subscription].contains($0.type) && $0.calendarIdentifier != usual && !["式神", "Shikigami"].contains($0.title)
        }.map { Shelf(id: $0.calendarIdentifier, title: $0.title, from: $0.source?.title ?? "") }
    }

    func items(_ shelf: String, _ from: Date, _ to: Date) throws -> [Item] {
        guard Store.access(.event) == .granted else { throw PlannerError.denied }
        guard let calendar = store.calendar(withIdentifier: shelf) else { return [] }
        let days = Calendar.current
        return store.events(matching: store.predicateForEvents(withStart: from, end: to, calendars: [calendar])).filter { $0.status != .canceled }.compactMap { e in
            guard var start = e.startDate, var end = e.endDate else { return nil }
            if e.isAllDay {
                // It ends at the last second of a day, or at the midnight after.
                start = days.startOfDay(for: start)
                let last = days.startOfDay(for: max(start, end.addingTimeInterval(-1)))
                end = days.date(byAdding: .day, value: 1, to: last) ?? end
            }
            return Item(from: start, to: end, whole: e.isAllDay, free: e.availability == .free, title: e.title ?? "")
        }
    }

    /// As fill made it, and nothing added.
    private func exact(_ item: EKCalendarItem, _ w: Written, _ e: Entry) -> Bool {
        guard let event = item as? EKEvent, w.day.isEmpty, !event.isAllDay, event.title == w.title, Store.same(event.startDate, w.start) else { return false }
        return Store.same(event.endDate, w.start.addingTimeInterval(Store.hour)) && (event.notes ?? "") == e.note && (event.location ?? "").isEmpty && event.url == nil
            && !event.hasAlarms && !event.hasRecurrenceRules && !event.hasAttendees
            && own(.event, named: e.list).contains { $0.calendarIdentifier == event.calendar?.calendarIdentifier }
    }

    private func add(_ e: Entry) async throws -> String {
        // Written before, and the word of it was lost.
        let same = Written(ref: "", title: e.title, start: e.start, day: e.day)
        if let item = await find(same, list: e.list) { return item.calendarItemIdentifier }
        let kind: EKEntityType = e.day.isEmpty ? .event : .reminder
        let item: EKCalendarItem = kind == .event ? EKEvent(eventStore: store) : EKReminder(eventStore: store)
        item.calendar = try calendar(kind, named: e.list)
        fill(item, e)
        return try save(item)
    }

    private func fill(_ item: EKCalendarItem, _ e: Entry) {
        item.title = e.title
        item.notes = e.note
        if let event = item as? EKEvent {
            // The user may have given it another length.
            let length = event.startDate != nil && event.endDate != nil ? max(event.endDate.timeIntervalSince(event.startDate), 0) : Store.hour
            event.startDate = e.start
            event.endDate = e.start.addingTimeInterval(length)
        } else if let reminder = item as? EKReminder {
            reminder.dueDateComponents = Store.components(e.day)
        }
    }

    private func save(_ item: EKCalendarItem) throws -> String {
        if let event = item as? EKEvent {
            try store.save(event, span: .thisEvent, commit: true)
        } else if let reminder = item as? EKReminder {
            try store.save(reminder, commit: true)
        }
        return item.calendarItemIdentifier
    }

    private func delete(_ item: EKCalendarItem) throws {
        if let event = item as? EKEvent {
            try store.remove(event, span: .thisEvent, commit: true)
        } else if let reminder = item as? EKReminder {
            try store.remove(reminder, commit: true)
        }
    }

    /// By its name, or, as a name may change when it syncs, by what it says in our own list.
    private func find(_ w: Written, list: String) async -> EKCalendarItem? {
        if !w.ref.isEmpty, let item = store.calendarItem(withIdentifier: w.ref) { return item }
        let kind: EKEntityType = w.day.isEmpty ? .event : .reminder
        let lists = own(kind, named: list)
        if lists.isEmpty { return nil }
        if kind == .event {
            let near = store.predicateForEvents(withStart: w.start.addingTimeInterval(-60), end: w.start.addingTimeInterval(60), calendars: lists)
            return store.events(matching: near).first { $0.title == w.title && Store.same($0.startDate, w.start) }
        }
        let all: [EKReminder] = await withCheckedContinuation { done in
            store.fetchReminders(matching: store.predicateForReminders(in: lists)) { done.resume(returning: $0 ?? []) }
        }
        return all.first { $0.title == w.title && Store.day($0.dueDateComponents) == w.day }
    }

    private func untouched(_ item: EKCalendarItem, _ w: Written) async -> Bool {
        guard item.title == w.title else { return false }
        if let event = item as? EKEvent { return w.day.isEmpty && !event.isAllDay && Store.same(event.startDate, w.start) }
        guard let reminder = item as? EKReminder else { return false }
        return !reminder.isCompleted && Store.day(reminder.dueDateComponents) == w.day
    }

    /// In whichever language it was made.
    private func own(_ kind: EKEntityType, named name: String) -> [EKCalendar] {
        store.calendars(for: kind).filter { [name, "式神", "Shikigami"].contains($0.title) && $0.allowsContentModifications && !$0.isSubscribed }
    }

    /// Where the user's own new entries go, else iCloud, else this Mac: not every account takes a new calendar.
    private func calendar(_ kind: EKEntityType, named name: String) throws -> EKCalendar {
        if let have = own(kind, named: name).first { return have }
        let usual = kind == .event ? store.defaultCalendarForNewEvents?.source : store.defaultCalendarForNewReminders()?.source
        var sources: [EKSource] = usual.map { [$0] } ?? []
        sources += store.sources.filter { $0.sourceType == .calDAV && $0.title == "iCloud" } + store.sources.filter { $0.sourceType == .local }
        var last: Error = PlannerError.denied
        for source in sources {
            let made = EKCalendar(for: kind, eventStore: store)
            made.title = name
            made.source = source
            do {
                try store.saveCalendar(made, commit: true)
                return made
            } catch { last = error }
        }
        throw last
    }

    private static func same(_ a: Date?, _ b: Date) -> Bool { a.map { abs($0.timeIntervalSince(b)) < 1 } ?? false }

    private static func components(_ day: String) -> DateComponents {
        let p = day.split(separator: "-").compactMap { Int($0) }
        var c = DateComponents()
        c.calendar = Calendar(identifier: .gregorian)
        if p.count == 3 { (c.year, c.month, c.day) = (p[0], p[1], p[2]) }
        return c
    }

    private static func day(_ c: DateComponents?) -> String {
        // With an hour it is no longer what was written.
        guard let c, let y = c.year, let m = c.month, let d = c.day, c.hour == nil else { return "" }
        return String(format: "%04d-%02d-%02d", y, m, d)
    }
}

final class Books: Planner {
    private let store = Store()
    func access() throws -> Access { Store.access() }
    func ask() async throws -> Access { await store.ask() }
    func put(e: Entry) async throws -> String { try await store.put(e) }
    func remove(e: Entry) async throws { try await store.remove(e) }
    func still(e: Entry) async throws { try await store.still(e) }
    func take(e: Entry) async throws { try await store.take(e) }
    func shelves() async throws -> [Shelf] { try await store.shelves() }
    func items(shelf: String, from: Date, to: Date) async throws -> [Item] { try await store.items(shelf, from, to) }
}
