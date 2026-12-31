import { Newsreader } from "next/font/google";

/** Only defines a variable; the file is fetched when a rule uses it. */
export const serif = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--ps-serif", preload: false });
