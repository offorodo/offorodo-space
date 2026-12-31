import { Icon } from "./icons";
import "./pin-dialog.css";

/** What a locked note shows in a list. */
export const LockedPreview = () => <>
  <span className="note-text note-veil" aria-hidden="true">Private words are kept here, out of sight until the right PIN opens this note again.</span>
  <span className="note-locked"><Icon name="lock" />Locked</span>
</>;
