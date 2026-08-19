const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const defaultOrg = {name:"", tax:"", phone:"", email:"", website:"", address:"", city:"", state:"", pincode:""};
let org = JSON.parse(localStorage.getItem("billflow_org") || "null") || defaultOrg;
let items = JSON.parse(localStorage.getItem("billflow_items") || "[]");
let invoices = JSON.parse(localStorage.getItem("billflow_invoices") || "[]");
let invoiceLines = [];

const money = n => `₹${Number(n || 0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const today = () => new Date().toISOString().slice(0,10);
const esc = s => String(s ?? "").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));

function saveAll(){
  localStorage.setItem("billflow_org",JSON.stringify(org));
  localStorage.setItem("billflow_items",JSON.stringify(items));
  localStorage.setItem("billflow_invoices",JSON.stringify(invoices));
  updateStats(); renderItems(); renderRecent();
}

function showSection(id){
  $$(".section").forEach(s=>s.classList.toggle("active",s.id===id));
  $$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.section===id));
  const titles={dashboard:"Dashboard",invoice:"Create Invoice",items:"Items",organization:"Organization"};
  $("#pageTitle").textContent=titles[id] || "Dashboard";
  $("#pageEyebrow").textContent=id==="invoice"?"Invoice workspace":"Billing workspace";
  $("#sidebar").classList.remove("open");
  if(id==="invoice") updatePreview();
}
$$(".nav-item").forEach(b=>b.addEventListener("click",()=>showSection(b.dataset.section)));
$("#headerCreateBtn").onclick=()=>showSection("invoice");
$("#startInvoice").onclick=()=>showSection("invoice");
$("#viewInvoiceSection").onclick=()=>showSection("invoice");
$("#mobileMenu").onclick=()=>$("#sidebar").classList.toggle("open");

function fillOrg(){
  Object.entries(org).forEach(([k,v])=>{const el=$("#org"+k.charAt(0).toUpperCase()+k.slice(1)); if(el) el.value=v||""});
}
$("#organizationForm").addEventListener("submit",e=>{
  e.preventDefault();
  ["name","tax","phone","email","website","address","city","state","pincode"].forEach(k=>{
    const el=$("#org"+k.charAt(0).toUpperCase()+k.slice(1)); org[k]=el.value.trim();
  });
  saveAll(); $("#orgSaved").textContent="Saved successfully.";
  setTimeout(()=>$("#orgSaved").textContent="",1800);
});

function openItemModal(item=null){
  $("#itemModal").classList.remove("hidden");
  $("#modalTitle").textContent=item?"Edit Item":"Add Item";
  $("#editItemId").value=item?.id||"";
  $("#itemName").value=item?.name||"";
  $("#itemDescription").value=item?.description||"";
  $("#itemPrice").value=item?.price ?? "";
  $("#itemTax").value=item?.tax ?? 0;
  setTimeout(()=>$("#itemName").focus(),50);
}
function closeModal(){$("#itemModal").classList.add("hidden")}
$("#addItemBtn").onclick=()=>openItemModal();
$("#closeModal").onclick=closeModal; $("#cancelModal").onclick=closeModal;
$("#itemModal").addEventListener("click",e=>{if(e.target===e.currentTarget)closeModal()});

$("#itemForm").addEventListener("submit",e=>{
  e.preventDefault();
  const id=$("#editItemId").value || crypto.randomUUID();
  const data={id,name:$("#itemName").value.trim(),description:$("#itemDescription").value.trim(),price:Number($("#itemPrice").value),tax:Number($("#itemTax").value||0)};
  const idx=items.findIndex(x=>x.id===id);
  if(idx>=0) items[idx]=data; else items.push(data);
  saveAll(); closeModal();
});

function renderItems(){
  const q=$("#itemSearch").value.toLowerCase();
  const filtered=items.filter(x=>(x.name+" "+x.description).toLowerCase().includes(q));
  $("#itemsTable").innerHTML=filtered.map(x=>`
    <tr>
      <td><strong>${esc(x.name)}</strong></td><td><small>${esc(x.description||"—")}</small></td>
      <td>${money(x.price)}</td><td>${x.tax}%</td>
      <td><button class="icon-btn edit-item" data-id="${x.id}" title="Edit">✎</button> <button class="icon-btn delete-item" data-id="${x.id}" title="Delete">×</button></td>
    </tr>`).join("");
  $("#itemsEmpty").classList.toggle("hidden",filtered.length>0);
  $$(".edit-item").forEach(b=>b.onclick=()=>openItemModal(items.find(x=>x.id===b.dataset.id)));
  $$(".delete-item").forEach(b=>b.onclick=()=>{
    if(confirm("Delete this item?")){items=items.filter(x=>x.id!==b.dataset.id);invoiceLines=invoiceLines.filter(l=>l.itemId!==b.dataset.id);saveAll();renderInvoiceLines();}
  });
}
$("#itemSearch").oninput=renderItems;

function nextInvoiceNo(){
  const n=invoices.length+1;
  return `INV-${new Date().getFullYear()}-${String(n).padStart(4,"0")}`;
}
function initInvoice(){
  $("#invoiceNumber").value=nextInvoiceNo();
  $("#invoiceDate").value=today();
  $("#dueDate").value=today();
  invoiceLines=[];
  renderInvoiceLines();
  updatePreview();
}
function addLine(itemId=""){
  invoiceLines.push({id:crypto.randomUUID(),itemId,qty:1});
  renderInvoiceLines();
}
$("#addInvoiceItem").onclick=()=>addLine();
function renderInvoiceLines(){
  const wrap=$("#invoiceItems");
  $("#noInvoiceItems").classList.toggle("hidden",invoiceLines.length>0);
  wrap.innerHTML=invoiceLines.map(line=>{
    const item=items.find(x=>x.id===line.itemId);
    return `<div class="invoice-item" data-line="${line.id}">
      <select class="line-item"><option value="">Select catalog item</option>${items.map(x=>`<option value="${x.id}" ${x.id===line.itemId?"selected":""}>${esc(x.name)} — ${money(x.price)}</option>`).join("")}</select>
      <input class="line-qty" type="number" min="1" step="1" value="${line.qty}">
      <div class="tax-col">${item?item.tax+"% tax":"—"}</div>
      <div class="item-total">${item?money(item.price*line.qty*(1+item.tax/100)):"—"}</div>
      <button class="icon-btn remove-line" title="Remove">×</button>
    </div>`;
  }).join("");
  $$(".invoice-item").forEach(row=>{
    const id=row.dataset.line, line=invoiceLines.find(x=>x.id===id);
    row.querySelector(".line-item").onchange=e=>{line.itemId=e.target.value;renderInvoiceLines();updatePreview()};
    row.querySelector(".line-qty").oninput=e=>{line.qty=Math.max(1,Number(e.target.value)||1);renderInvoiceLines();updatePreview()};
    row.querySelector(".remove-line").onclick=()=>{invoiceLines=invoiceLines.filter(x=>x.id!==id);renderInvoiceLines();updatePreview()};
  });
  updatePreview();
}

function getCustomer(){
  return {
    name:$("#customerName").value.trim(),phone:$("#customerPhone").value.trim(),email:$("#customerEmail").value.trim(),
    tax:$("#customerTax").value.trim(),city:$("#customerCity").value.trim(),address:$("#customerAddress").value.trim()
  };
}
function calculate(){
  let subtotal=0,tax=0;
  invoiceLines.forEach(l=>{const i=items.find(x=>x.id===l.itemId);if(i){const base=i.price*l.qty;subtotal+=base;tax+=base*i.tax/100;}});
  return {subtotal,tax,total:subtotal+tax};
}
function previewHTML(){
  const c=getCustomer(), totals=calculate(), no=esc($("#invoiceNumber").value), date=esc($("#invoiceDate").value), due=esc($("#dueDate").value);
  const orgAddress=[org.address,org.city,org.state,org.pincode].filter(Boolean).join(", ");
  const rows=invoiceLines.map(l=>{
    const i=items.find(x=>x.id===l.itemId); if(!i)return "";
    const base=i.price*l.qty, tax=base*i.tax/100;
    return `<tr><td>${esc(i.name)}<br><span class="muted">${esc(i.description||"")}</span></td><td>${l.qty}</td><td>${money(i.price)}</td><td>${i.tax}%</td><td>${money(base+tax)}</td></tr>`;
  }).join("");
  return `<div class="paper-head">
    <div><h2>${esc(org.name||"Your Organization")}</h2><div class="muted">${esc(orgAddress)}</div><div class="muted">${esc(org.phone)} ${org.email?"· "+esc(org.email):""}</div>${org.tax?`<div class="muted">Tax ID: ${esc(org.tax)}</div>`:""}</div>
    <div class="invoice-label"><span class="muted">INVOICE</span><strong>${no}</strong><div class="muted">Date: ${date}</div><div class="muted">Due: ${due}</div></div>
  </div>
  <div class="bill-grid"><div><h4>Bill To</h4><p><strong>${esc(c.name||"Customer Name")}</strong></p><p>${esc(c.address)}</p><p>${esc(c.city)}</p><p>${esc(c.phone)} ${c.email?"· "+esc(c.email):""}</p>${c.tax?`<p>Tax ID: ${esc(c.tax)}</p>`:""}</div><div></div></div>
  <table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Tax</th><th>Amount</th></tr></thead><tbody>${rows||`<tr><td colspan="5" style="text-align:center">No items selected</td></tr>`}</tbody></table>
  <div class="paper-total"><div class="total-line"><span>Subtotal</span><span>${money(totals.subtotal)}</span></div><div class="total-line"><span>Tax</span><span>${money(totals.tax)}</span></div><div class="total-line grand"><span>Total</span><span>${money(totals.total)}</span></div></div>
  ${$("#invoiceNotes").value.trim()?`<div class="paper-notes"><strong>Notes / Terms</strong><div>${esc($("#invoiceNotes").value).replace(/\n/g,"<br>")}</div></div>`:""}
  <div class="muted" style="margin-top:25px;text-align:center">Thank you for your business.</div>`;
}
function updatePreview(){$("#invoicePreview").innerHTML=previewHTML()}

["invoiceNumber","invoiceDate","dueDate","customerName","customerPhone","customerEmail","customerTax","customerCity","customerAddress","invoiceNotes"].forEach(id=>$("#"+id).addEventListener("input",updatePreview));

function saveInvoice(){
  const c=getCustomer();
  if(!c.name){alert("Please enter customer/company name.");$("#customerName").focus();return false}
  if(!invoiceLines.some(x=>x.itemId)){alert("Please add at least one catalog item.");return false}
  const totals=calculate();
  invoices.unshift({id:crypto.randomUUID(),number:$("#invoiceNumber").value,date:$("#invoiceDate").value,customer:c.name,total:totals.total,createdAt:new Date().toISOString()});
  saveAll(); return true;
}
$("#printBtn").onclick=()=>{
  if(!saveInvoice())return;
  $("#printArea").innerHTML=`<div class="print-invoice">${previewHTML()}</div>`;
  window.print();
  setTimeout(()=>{$("#printArea").innerHTML=""},1000);
  $("#invoiceNumber").value=nextInvoiceNo();
};

function renderRecent(){
  const el=$("#recentInvoices");
  if(!invoices.length){el.className="invoice-list empty-state";el.textContent="No invoices yet. Create your first invoice.";return}
  el.className="invoice-list";
  el.innerHTML=invoices.slice(0,8).map(x=>`<div class="invoice-row"><div><strong>${esc(x.number)}</strong><br><small>${esc(x.customer)}</small></div><div>${esc(x.date)}</div><div>${money(x.total)}</div><div><span class="success-text">Saved</span></div></div>`).join("");
}
function updateStats(){
  $("#statInvoices").textContent=invoices.length;
  $("#statItems").textContent=items.length;
  $("#statValue").textContent=money(invoices.reduce((a,x)=>a+Number(x.total||0),0));
}

fillOrg(); renderItems(); renderRecent(); updateStats(); initInvoice();
