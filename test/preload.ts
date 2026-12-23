// The tests expect English unless they ask for another language, whatever this computer runs in.
delete process.env.OCS_LANG;
process.env.SHIKIGAMI_LANG = "en";
