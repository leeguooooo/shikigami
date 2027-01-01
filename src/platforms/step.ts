// What the service and the window that connects a chat app say to each other.
/** What came of a step, and which one is next: the window sends `next` back once the user did what this one asks. All its words come from here. */
export interface Step {
  done: boolean; live?: boolean; text: string;
  /** "scan" and "wait" are asked again every two seconds, "again" is a button. With any other name the user agrees, or fills in what `ask` lists: that comes back one a line. */
  next?: string;
  /** What went wrong. The step stays as it is. */
  wrong?: string;
  /** To be scanned. May be another one each time. */
  qr?: string;
  /** like: what it looks like, as a pattern for the whole of it that JavaScript and Go both read. Once the user went to the page, the window fills it in as they copy it there. */
  ask?: { label: string; secret?: boolean; like?: string }[];
  /** A page to open. It is the button of the step until the user went there; then `next` follows. */
  link?: { url: string; label: string; /** Goes to the clipboard first. */ copy?: string; /** The service opens it: the button sends this step instead. */ next?: string };
  /** To be typed in on the page, or in the chat app itself. */
  code?: string;
  /** What the button that sends `next` says, where it is not the usual. */
  button?: string;
  /** Another way to go on, as a second button. */
  also?: { label: string; next: string };
  /** What can be clicked instead of typing: a click sends `next` as if it had been typed. A second line of the label says where it is from. */
  pick?: { label: string; next: string }[];
}
