"use client";

import { askConfirm } from "./ask";
import { useEffect,useMemo,useState } from "react";
import { getApi } from "@/lib/api";
import type { Collection,CollectionDetail,LibraryItemType } from "@/lib/api/types";
import { Button,Field,Notice,Skeleton,Empty } from "./ui";
import { IconButton } from "./icons";
import { Head, Modal, Row, useHomepage, Search, matches, ErrorNote } from "./library";
import { useCreate } from "./Shortcuts";
import { useAccess } from "./Access";
import { useStored } from "./useStored";
import { readCache, writeCache } from "@/lib/cache";

type Choice={type:LibraryItemType;id:string;title:string};
export function CollectionsPanel(){
  const {guest,can}=useAccess();
  const [collections,setCollections]=useStored<Collection[]>("collections",[]);
  const [selected,setSelected]=useState("");
  const [detail,setDetail]=useState<CollectionDetail|null>(null);
  const [choices,setChoices]=useState<Choice[]>([]);
  const [newTitle,setNewTitle]=useState("");
  const [newDescription,setNewDescription]=useState("");
  const [choice,setChoice]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [query, setQuery] = useState("");

  const [adding,setAdding]=useState(false);
  const [editId,setEditId]=useState("");
  const home=useHomepage("collection",setError);
  useEffect(()=>{
    const controller=new AbortController();
    Promise.all([
      getApi().getCollections(controller.signal),
      can("projects")?getApi().getProjects(controller.signal):[],
      can("bookmarks")?getApi().getBookmarks(controller.signal):[],
      can("notes")?getApi().getVaults(controller.signal):[]
    ]).then(async([groups,projects,bookmarks,vaults])=>{
      setCollections(groups);if(groups.length)setSelected(groups[0].id);
      const notes=await Promise.all(vaults.map(v=>getApi().getNotes(v.id,controller.signal)));
      setChoices([
        ...projects.map(x=>({type:"project" as const,id:x.id,title:x.title})),
        ...bookmarks.map(x=>({type:"bookmark" as const,id:x.id,title:x.title})),
        ...notes.flat().map(x=>({type:"note" as const,id:x.id,title:x.name.replace(/\.md$/i,"")}))
      ]);
    }).catch(()=>{if(!controller.signal.aborted&&!readCache<unknown[]>("collections")?.length)setError("Could not load your library items.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[can]);

  useEffect(()=>{
    if(!selected){setDetail(null);return;}
    const controller=new AbortController();
    const saved=readCache<CollectionDetail>(`collection:${selected}`);
    if(saved)setDetail(saved);
    getApi().getCollection(selected,controller.signal).then(fresh=>{writeCache(`collection:${selected}`,fresh);setDetail(fresh);})
      .catch(()=>{if(!controller.signal.aborted&&!saved)setError("Could not open this collection.");});
    return()=>controller.abort();
  },[selected]);

  const available=useMemo(()=>choices.filter(item=>!detail?.items.some(existing=>existing.item_type===item.type&&existing.item_id===item.id)),[choices,detail]);
  function close(){setAdding(false);setEditId("");setNewTitle("");setNewDescription("");}
  async function create(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");
    try{
      const input={title:newTitle.trim(),description:newDescription.trim()};
      const item=editId?await getApi().updateCollection(editId,input):await getApi().createCollection(input);
      setCollections(old=>editId?old.map(x=>x.id===item.id?item:x):[item,...old]);
      if(detail&&detail.id===item.id)setDetail({...detail,...item});
      setSelected(item.id);close();
    }catch{setError("Could not save this collection.");}finally{setBusy(false);}
  }
  async function addItem(){
    if(!selected||!choice)return;
    const [type,id]=choice.split(":") as [LibraryItemType,string];
    setBusy(true);setError("");
    try{await getApi().addCollectionItem(selected,type,id);setDetail(await getApi().getCollection(selected));setChoice("");}
    catch{setError("Could not add this item. It may already belong to the collection.");}
    finally{setBusy(false);}
  }
  async function removeItem(type:LibraryItemType,id:string){
    if(!selected)return;setBusy(true);setError("");
    try{await getApi().removeCollectionItem(selected,type,id);setDetail(await getApi().getCollection(selected));}
    catch{setError("Could not remove this item.");}finally{setBusy(false);}
  }
  async function removeCollection(id:string){
    setBusy(true);setError("");
    try{await getApi().deleteCollection(id);const rest=collections.filter(x=>x.id!==id);setCollections(rest);if(selected===id)setSelected(rest[0]?.id??"");}
    catch{setError("Could not delete this collection.");}finally{setBusy(false);}
  }
  async function publish(item:(typeof collections)[number]){
    if(!home.has(item.id)&&item.visibility!=="public"){
      if(!(await askConfirm(`Make “${item.title}” public?`, { message: "It will show on your homepage.", ok: "Make public" })))return;
      try{const saved=await getApi().updateCollection(item.id,{title:item.title,description:item.description,visibility:"public"});setCollections(old=>old.map(x=>x.id===saved.id?saved:x));}
      catch{setError("Could not make this public.");return;}
    }
    await home.toggle(item.id);
  }
  useCreate("collection",()=>{close();setAdding(true);},!loading);
  if(loading&&!collections.length)return <><h1>Collections</h1><Skeleton lines={5}/></>;
  return <section>
    <Head title="Collections" onAdd={()=>{close();setAdding(true);}} />
    {error && <ErrorNote text={error} />}
    {collections.length > 5 && <Search value={query} onChange={setQuery} />}
    <ul className="list">
      {collections.filter(x => matches(query, x.title, x.description)).map(item=><Row key={item.id} title={item.title} sub={item.description} onOpen={()=>setSelected(item.id)}>
        {!guest&&<><IconButton icon="edit" label="Edit" onClick={()=>{setEditId(item.id);setNewTitle(item.title);setNewDescription(item.description);}} />
        <IconButton icon={home.has(item.id)?"homeOff":"home"} label={home.has(item.id)?"Remove from homepage":"Add to homepage"} aria-pressed={home.has(item.id)} onClick={()=>void publish(item)} />
        <IconButton icon="trash" label="Delete" className="danger" disabled={busy} onClick={()=>void removeCollection(item.id)} /></>}
      </Row>)}
    </ul>
    {!collections.length&&!error&&<Empty title="No collections yet" hint="Group projects, bookmarks and notes that belong together." action="New collection" onAction={()=>{close();setAdding(true);}} />}
    {detail&&<section><h2>{detail.title}</h2>
      <div className="adder">
          <label className="field"><span>Add an existing item</span><select className="input" value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Choose an item</option>{available.map(x=><option key={x.type+":"+x.id} value={x.type+":"+x.id}>{x.title} · {x.type}</option>)}</select></label>
          <Button primary disabled={busy||!choice} onClick={()=>void addItem()}>Add to collection</Button>
        </div>
        {detail.items.length?detail.items.map(item=><div key={item.item_type+":"+item.item_id} className="item"><div><strong>{item.item_title}</strong><p className="muted">{item.item_type}</p></div>{!guest&&<Button disabled={busy} onClick={()=>void removeItem(item.item_type,item.item_id)}>Remove</Button>}</div>):<p className="muted">This collection is empty. Add projects, notes or bookmarks above.</p>}
      </section>}
    {(adding||editId)&&<Modal title={editId?"Edit collection":"New collection"} onClose={close}>
      <form onSubmit={create}>
        {error&&<Notice>{error}</Notice>}
        <label className="field"><span>Name</span><input className="input" required maxLength={200} autoFocus value={newTitle} onChange={e=>setNewTitle(e.target.value)}/></label>
        <label className="field"><span>Description</span><textarea className="input" rows={2} value={newDescription} onChange={e=>setNewDescription(e.target.value)}/></label>
        <div className="dialog-actions"><Button primary type="submit" disabled={busy||!newTitle.trim()}>{busy?"Saving…":"Save"}</Button></div>
      </form>
    </Modal>}
  </section>;
}
