export type DataSource = "api" | "mock";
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
  user: { id: string; username: string; role: "owner" };
  csrf_token: string;
}
/** PROPOSED: the dashboard is not part of the contract. */
export interface DashboardData {
  source: DataSource;
  notes: { total: number; updatedThisWeek: number };
  recentFiles: { id: string; name: string; sizeBytes: number; updatedAt: string }[];
  bookmarks: { id: string; title: string; url: string }[];
  tasksDue: { id: string; title: string; dueAt: string }[];
  storage: { usedBytes: number; quotaBytes: number } | null;
  activity: { id: string; text: string; at: string }[];
  jobs: { running: number; queued: number; failed: number } | null;
  backup: { status: "ok" | "stale" | "unknown"; lastSuccessAt: string | null };
}
export type LibraryItemType = "project" | "bookmark" | "note";
export interface Collection { id:string; title:string; description:string; visibility:"private"|"unlisted"|"public"; sort_order:number; created_at:string; updated_at:string; }
export interface CollectionItem { item_type:LibraryItemType; item_id:string; sort_order:number; created_at:string; item_title:string; }
export interface CollectionDetail extends Collection { items:CollectionItem[]; }
export interface Bookmark { id: string; title: string; url: string; description: string; tags_json: string; visibility: "private" | "unlisted" | "public"; category: string; sort_order: number; created_at: string; updated_at: string; }
export type BookmarkInput = { title: string; url: string; description?: string; tags?: string[]; visibility?: "private" | "unlisted" | "public"; category?: string; sort_order?: number };
export interface Project { id: string; title: string; description: string; url: string; repository_url: string | null; preview_url: string | null; category: string; tags_json: string; visibility: "private" | "unlisted" | "public"; sort_order: number; created_at: string; updated_at: string; }
export type ProjectInput = { title: string; description: string; url: string; repository_url?: string | null; preview_url?: string | null; category?: string; tags?: string[]; visibility?: "private" | "unlisted" | "public"; sort_order?: number };
export interface HomepageConfig { title:string; description:string; show_projects:boolean; show_bookmarks:boolean; show_collections:boolean; selected_project_ids:string[]; selected_bookmark_ids:string[]; selected_collection_ids:string[]; }
export interface SpaceApi {
  getHomepageConfig(signal?:AbortSignal):Promise<HomepageConfig>;
  updateHomepageConfig(input:HomepageConfig,signal?:AbortSignal):Promise<HomepageConfig>;
  getStatus(signal?: AbortSignal): Promise<ApiStatus>;
  getSession(signal?: AbortSignal): Promise<Session>;
  login(username: string, password: string, signal?: AbortSignal): Promise<Session>;
  logout(signal?: AbortSignal): Promise<void>;
  getDashboard(signal?: AbortSignal): Promise<DashboardData>;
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
  createVault(name: string, signal?: AbortSignal): Promise<{ id: string; name: string }>;
  getNotes(vaultId: string, signal?: AbortSignal): Promise<{ id: string; name: string; content: string; updated_at: string }[]>;
  updateNote(id: string, content: string, signal?: AbortSignal): Promise<void>;
  deleteNote(id: string, signal?: AbortSignal): Promise<void>;
  createNote(vaultId: string, title: string, content: string, signal?: AbortSignal): Promise<{ id: string; path: string; content: string }>;
}
