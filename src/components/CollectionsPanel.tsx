"use client";

import { useEffect,useMemo,useState } from "react";
import { getApi } from "@/lib/api";
import type { Collection,CollectionDetail,LibraryItemType } from "@/lib/api/types";
import { Button,Field,Notice,Skeleton } from "./ui";
import { Head, Modal, Row, useHomepage } from "./library";

type Choice={type:LibraryItemType;id:string;title:string};
export function CollectionsPanel(){
  const [collections,setCollections]=useState<Collection[]>([]);
  const [selected,setSelected]=useState("");
  const [detail,setDetail]=useState<CollectionDetail|null>(null);
  const [choices,setChoices]=useState<Choice[]>([]);
  const [newTitle,setNewTitle]=useState("");
  const [newDescription,setNewDescription]=useState("");
  const [choice,setChoice]=useState("");
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  const [adding,setAdding]=useState(false);
  const [editId,setEditId]=useState("");
  const home=useHomepage("collection",setError);
  useEffect(()=>{
    const controller=new AbortController();
    Promise.all([
      getApi().getCollections(controller.signal),
      getApi().getProjects(controller.signal),
      getApi().getBookmarks(controller.signal),
      getApi().getVaults(controller.signal)
    ]).then(async([groups,projects,bookmarks,vaults])=>{
      setCollections(groups);if(groups.length)setSelected(groups[0].id);
      const notes=await Promise.all(vaults.map(v=>getApi().getNotes(v.id,controller.signal)));
      setChoices([
        ...projects.map(x=>({type:"project" as const,id:x.id,title:x.title})),
        ...bookmarks.map(x=>({type:"bookmark" as const,id:x.id,title:x.title})),
        ...notes.flat().map(x=>({type:"note" as const,id:x.id,title:x.name.replace(/\.md$/i,"")}))
      ]);
    }).catch(()=>{if(!controller.signal.aborted)setError("Could not load your library items.");})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[]);

  useEffect(()=>{
    if(!selected){setDetail(null);return;}
    const controller=new AbortController();
    getApi().getCollection(selected,controller.signal).then(setDetail)
      .catch(()=>{if(!controller.signal.aborted)setError("Could not open this collection.");});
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
    if(!window.confirm("Move this collection to the trash?"))return;
    setBusy(true);setError("");
    try{await getApi().deleteCollection(id);const rest=collections.filter(x=>x.id!==id);setCollections(rest);if(selected===id)setSelected(rest[0]?.id??"");}
    catch{setError("Could not delete this collection.");}finally{setBusy(false);}
  }
  async function publish(item:(typeof collections)[number]){
    if(!home.has(item.id)&&item.visibility!=="public"){
      if(!window.confirm(`Make “${item.title}” public and show it on your homepage?`))return;
      try{const saved=await getApi().updateCollection(item.id,{title:item.title,description:item.description,visibility:"public"});setCollections(old=>old.map(x=>x.id===saved.id?saved:x));}
      catch{setError("Could not make this public.");return;}
    }
    await home.toggle(item.id);
  }
  if(loading)return <><h1>Collections</h1><Skeleton lines={5}/></>;
  return <section>
    <Head title="Collections" onAdd={()=>{close();setAdding(true);}} />
    {error&&<div role="alert"><Notice>{error}</Notice></div>}
    <ul className="list">
      {collections.map(item=><Row key={item.id} title={item.title} sub={item.description} onOpen={()=>setSelected(item.id)}>
        <button onClick={()=>{setEditId(item.id);setNewTitle(item.title);setNewDescription(item.description);}}>Edit</button>
        <button onClick={()=>void publish(item)}>{home.has(item.id)?"Remove from homepage":"Add to homepage"}</button>
        <button className="danger" disabled={busy} onClick={()=>void removeCollection(item.id)}>Delete</button>
      </Row>)}
    </ul>
    {!collections.length&&!error&&<p className="muted">No collections yet. Press + to add one.</p>}
    {detail&&<section><h2>{detail.title}</h2>
      <div style={{display:"flex",gap:8,alignItems:"end",flexWrap:"wrap",margin:"20px 0"}}>
          <label className="field" style={{flex:"1 1 260px"}}><span>Add an existing item</span><select className="input" value={choice} onChange={e=>setChoice(e.target.value)}><option value="">Choose an item</option>{available.map(x=><option key={x.type+":"+x.id} value={x.type+":"+x.id}>{x.title} · {x.type}</option>)}</select></label>
          <Button primary disabled={busy||!choice} onClick={()=>void addItem()}>Add to collection</Button>
        </div>
        {detail.items.length?detail.items.map(item=><div key={item.item_type+":"+item.item_id} style={{display:"flex",justifyContent:"space-between",gap:12,padding:"12px 0",borderTop:"1px solid var(--border, #ddd)"}}><div><strong>{item.item_title}</strong><p className="muted" style={{fontSize:12}}>{item.item_type}</p></div><Button disabled={busy} onClick={()=>void removeItem(item.item_type,item.item_id)}>Remove</Button></div>):<p className="muted">This collection is empty. Add projects, notes or bookmarks above.</p>}
      </section>}
    {(adding||editId)&&<Modal title={editId?"Edit collection":"New collection"} onClose={close}>
      <form onSubmit={create}>
        {error&&<Notice>{error}</Notice>}
        <label className="field"><span>Name</span><input className="input" required maxLength={200} autoFocus value={newTitle} onChange={e=>setNewTitle(e.target.value)}/></label>
        <label className="field"><span>Description</span><textarea className="input" rows={2} value={newDescription} onChange={e=>setNewDescription(e.target.value)}/></label>
        <button type="submit" className="btn primary" disabled={busy||!newTitle.trim()}>Save</button>
      </form>
    </Modal>}
  </section>;
}
