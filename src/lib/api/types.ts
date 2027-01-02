export type ApiErrorKind = "unauthorized" | "server" | "network" | "client" | "not_implemented";

export class ApiError extends Error {
  constructor(public kind: ApiErrorKind, message: string, public status = 0, public code = "") {
    super(message);
    this.name = "ApiError";
  }
}

/** Verified against offorodo-space-api: GET /api/v1/status */
export interface ApiStatus { ok: boolean; api: string; database: "connected" | "unavailable" }

/** Contract 1.0.0 `SessionResponse.data`. Not implemented by the API yet. */
export interface Session {
  session: { id: string; expires_at: string; created_at: string };
  user: { id: string; username: string; role: "owner" | "guest" };
  csrf_token: string;
  /** Present when signed in with a temporary password. */
  guest?: { label: string; sections: string[] };
}
export interface GuestPass { id: string; label: string; sections: string[]; created_at: string; expires_at: string; }
export interface GuestPassInput { label: string; sections: string[]; duration_minutes: number; current_password: string; password?: string; }
export type ItemType = "project" | "bookmark" | "collection" | "note";
export interface Overview {
  counts: { projects: number; public_projects: number; bookmarks: number; collections: number; notes: number; note_bytes: number };
  recent: { type: ItemType; id: string; title: string; updated_at: string }[];
  failed_logins_7d: number;
}
export interface SearchHit { type: ItemType; id: string; title: string; url: string | null; }
export interface TrashItem { type: ItemType; id: string; title: string; deleted_at: string; }
export interface Activity { id: string; action: string; resource_type: string | null; resource_id: string | null; created_at: string; }
export interface ActiveSession { id: string; created_at: string; expires_at: string; current: boolean; }
export type LibraryItemType = "project" | "bookmark" | "note";
export interface Collection { id:string; title:string; description:string; visibility:"private"|"unlisted"|"public"; sort_order:number; created_at:string; updated_at:string; }
export interface CollectionItem { item_type:LibraryItemType; item_id:string; sort_order:number; created_at:string; item_title:string; }
export interface CollectionDetail extends Collection { items:CollectionItem[]; }
export interface Bookmark { id: string; title: string; url: string; description: string; tags_json: string; visibility: "private" | "unlisted" | "public"; category: string; sort_order: number; created_at: string; updated_at: string; vault_id?: string | null; }
export type BookmarkInput = { title: string; url: string; description?: string; tags?: string[]; visibility?: "private" | "unlisted" | "public"; category?: string; sort_order?: number; vault_id?: string };
export interface Project { id: string; title: string; description: string; url: string; repository_url: string | null; preview_url: string | null; category: string; tags_json: string; visibility: "private" | "unlisted" | "public"; sort_order: number; created_at: string; updated_at: string; }
export type ProjectInput = { title: string; description: string; url: string; repository_url?: string | null; preview_url?: string | null; category?: string; tags?: string[]; visibility?: "private" | "unlisted" | "public"; sort_order?: number };
export interface Section { id:string; heading:string; body:string; hidden?:boolean; }
export interface HomeLink { id:string; title:string; url:string; note:string; }
export interface TimelineRow { id:string; when:string; title:string; note:string; }
export interface Extras { now?:string; quote?:string; quote_by?:string; timeline?:TimelineRow[]; interests?:string[]; contact?:string; email?:string; }
export interface HomepageConfig { extras?:Extras; links?:HomeLink[]; order?:string[]; hidden_blocks?:string[]; sections?:Section[]; draft?:HomepageConfig; publish?:boolean; title:string; description:string; show_projects:boolean; show_bookmarks:boolean; show_collections:boolean; selected_project_ids:string[]; selected_bookmark_ids:string[]; selected_collection_ids:string[]; }
export interface Mark { id: string; note_id: string; kind: "highlight" | "place"; start: number; quote: string; note: string; created_at: string; }
export interface SpaceApi {
  getMarks(noteId: string, signal?: AbortSignal): Promise<Mark[]>;
  addMark(noteId: string, input: { kind: Mark["kind"]; start: number; quote: string }, signal?: AbortSignal): Promise<Mark>;
  updateMark(id: string, note: string, signal?: AbortSignal): Promise<void>;
  deleteMark(id: string, signal?: AbortSignal): Promise<void>;
  getHomepageConfig(signal?:AbortSignal):Promise<HomepageConfig>;
  updateHomepageConfig(input:Omit<HomepageConfig,"draft"> & { draft?:boolean },signal?:AbortSignal):Promise<HomepageConfig>;
  getStatus(signal?: AbortSignal): Promise<ApiStatus>;
  getSession(signal?: AbortSignal): Promise<Session>;
  login(username: string, password: string, signal?: AbortSignal): Promise<Session>;
  logout(signal?: AbortSignal): Promise<void>;
  guestLogin(password: string): Promise<Session>;
  getGuestPasses(): Promise<GuestPass[]>;
  /** `password` comes back only when it was generated. */
  createGuestPass(input: GuestPassInput): Promise<GuestPass & { password?: string }>;
  cancelGuestPass(id: string): Promise<void>;
  getOverview(signal?: AbortSignal): Promise<Overview>;
  search(query: string, signal?: AbortSignal): Promise<SearchHit[]>;
  getActivity(signal?: AbortSignal): Promise<Activity[]>;
  getTrash(signal?: AbortSignal): Promise<TrashItem[]>;
  clearTrash(signal?: AbortSignal): Promise<{ count: number; bytes: number }>;
  restore(type: ItemType, id: string, signal?: AbortSignal): Promise<void>;
  getSessions(signal?: AbortSignal): Promise<ActiveSession[]>;
  revokeSession(id: string, signal?: AbortSignal): Promise<void>;
  changePassword(current: string, next: string, signal?: AbortSignal): Promise<void>;
  emailResetLink(username: string): Promise<void>;
  resetPassword(token: string, next: string): Promise<void>;
  recoverPassword(username: string, code: string, next: string): Promise<void>;
  getRecoveryStatus(signal?: AbortSignal): Promise<{ remaining: number }>;
  createRecoveryCodes(current: string): Promise<string[]>;
  getCollections(signal?: AbortSignal): Promise<Collection[]>;
  getCollection(id:string, signal?:AbortSignal):Promise<CollectionDetail>;
  createCollection(input:{title:string;description?:string},signal?:AbortSignal):Promise<Collection>;
  updateCollection(id:string,input:Partial<{title:string;description:string;visibility:"private"|"unlisted"|"public"}>,signal?:AbortSignal):Promise<Collection>;
  deleteCollection(id:string,signal?:AbortSignal):Promise<void>;
  addCollectionItem(id:string,item_type:LibraryItemType,item_id:string,signal?:AbortSignal):Promise<void>;
  removeCollectionItem(id:string,item_type:LibraryItemType,item_id:string,signal?:AbortSignal):Promise<void>;
  getBookmarks(signal?: AbortSignal): Promise<Bookmark[]>;
  createBookmark(input: BookmarkInput, signal?: AbortSignal): Promise<Bookmark>;
  updateBookmark(id: string, input: Partial<BookmarkInput>, signal?: AbortSignal): Promise<Bookmark>;
  deleteBookmark(id: string, signal?: AbortSignal): Promise<void>;
  getProjects(signal?: AbortSignal): Promise<Project[]>;
  createProject(input: ProjectInput, signal?: AbortSignal): Promise<Project>;
  updateProject(id: string, input: Partial<ProjectInput>, signal?: AbortSignal): Promise<Project>;
  deleteProject(id: string, signal?: AbortSignal): Promise<void>;
  getVaults(signal?: AbortSignal): Promise<{ id: string; name: string }[]>;
  getBookmarkVaults(): Promise<{ id: string; name: string }[]>;
  createBookmarkVault(name: string): Promise<{ id: string; name: string }>;
  renameBookmarkVault(id: string, name: string): Promise<void>;
  deleteBookmarkVault(id: string): Promise<void>;
  renameVault(id: string, name: string): Promise<void>;
  deleteVault(id: string): Promise<void>;
  createVault(name: string, signal?: AbortSignal): Promise<{ id: string; name: string }>;
  getNotes(vaultId: string, signal?: AbortSignal): Promise<({ id: string; name: string; content: string; updated_at: string } & import("../noteMeta").ServerMeta)[]>;
  updateNote(id: string, content: string, title?: string, signal?: AbortSignal): Promise<void>;
  deleteNote(id: string, signal?: AbortSignal): Promise<void>;
  moveNote(id: string, vaultId: string, signal?: AbortSignal): Promise<void>;
  createNote(vaultId: string, title: string, content: string, signal?: AbortSignal): Promise<{ id: string; path: string; content: string }>;
}
