/*************************
 * CONFIG
 *************************/
const IA_ENDPOINT = "https://prepa-ia.ikev-2912.workers.dev"; // tu worker

/*************************
 * DOM
 *************************/
const notesEl   = document.getElementById("notes");
const subjectEl = document.getElementById("subject");
const topicEl   = document.getElementById("topic");
const modeEl    = document.getElementById("mode");
const levelEl   = document.getElementById("level");

const btnGenerate = document.getElementById("btnGenerate");
const btnClear    = document.getElementById("btnClear");
const btnCopy     = document.getElementById("btnCopy");
const btnTxt      = document.getElementById("btnTxt");
const btnPdf      = document.getElementById("btnPdf");

const resultEl = document.getElementById("result");
const statusEl = document.getElementById("status");

let lastResponse = null;
let lastText = "";

/*************************
 * UI helpers
 *************************/
function setStatus(text, isError=false){
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#ff8080" : "#9ad0ff";
}

function escapeHtml(s){
  return (s ?? "").toString()
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;");
}

function renderPre(text){
  resultEl.innerHTML = `<pre style="white-space:pre-wrap;word-break:break-word;margin:0">${escapeHtml(text)}</pre>`;
}

/*************************
 * Convert JSON -> texto bonito
 *************************/
function toPrettyText(data){
  if (!data) return "";

  // Si tu worker regresara {text:"..."} (a veces)
  if (typeof data.text === "string" && data.text.trim()) return data.text.trim();

  // Resumen
  if (typeof data.summary === "string" && data.summary.trim()) {
    let out = data.title ? `${data.title}\n\n` : "";
    out += data.summary.trim();
    if (Array.isArray(data.bullets) && data.bullets.length){
      out += `\n\nPUNTOS:\n- ${data.bullets.join("\n- ")}`;
    }
    return out;
  }

  // Puntos clave
  if (Array.isArray(data.points) && data.points.length){
    return `PUNTOS CLAVE:\n- ${data.points.join("\n- ")}`;
  }

  // Flashcards
  if (Array.isArray(data.cards) && data.cards.length){
    return data.cards.map((c,i)=>`${i+1}) ${c.q}\n   ${c.a}`).join("\n\n");
  }

  // Quiz
  if (Array.isArray(data.quiz) && data.quiz.length){
    return data.quiz.map((q,i)=>{
      const opts = (q.options||[]).map((o,idx)=>`   ${idx+1}. ${o}`).join("\n");
      const correct = Number.isFinite(q.answer_index) ? (q.answer_index+1) : "?";
      return `${i+1}) ${q.q}\n${opts}\n✅ Correcta: ${correct}\n💡 ${q.explanation || ""}`;
    }).join("\n\n");
  }

  // Investigaciones (sections)
  if (Array.isArray(data.sections) && data.sections.length){
    let out = data.title ? `${data.title}\n\n` : "INVESTIGACIÓN\n\n";
    data.sections.forEach((s, idx)=>{
      const heading = s.heading || `Sección ${idx+1}`;
      out += `${idx+1}) ${heading}\n`;
      const bullets = Array.isArray(s.bullets) ? s.bullets : [];
      bullets.forEach(b => { out += `- ${b}\n`; });
      out += "\n";
    });
    const concl = data.conclusion?.bullets || [];
    if (concl.length){
      out += `CONCLUSIÓN\n`;
      concl.forEach(b => { out += `- ${b}\n`; });
    }
    return out.trim();
  }

  // Fallback: imprime el JSON completo
  return JSON.stringify(data, null, 2);
}

/*************************
 * GENERATE
 *************************/
async function generate(){
  const notes = notesEl.value.trim();
  if(!notes){
    setStatus("Pega apuntes primero ❌", true);
    renderPre("⚠️ No hay apuntes.");
    return;
  }

  setStatus("Generando…");
  btnGenerate.disabled = true;

  try{
    const payload = {
      task: modeEl.value, // FLASHCARDS | QUIZ | RESUMEN | PUNTOS | INVESTIGACION_...
      notes,
      subject: subjectEl.value.trim(),
      topic: topicEl.value.trim(),
      level: levelEl.value.trim()
    };

    const res = await fetch(IA_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type":"application/json" },
      body: JSON.stringify(payload)
    });

    const data = await res.json().catch(()=>null);

    if(!res.ok){
      lastResponse = null;
      lastText = "";
      setStatus("Error ❌", true);
      renderPre(data ? JSON.stringify(data, null, 2) : `HTTP ${res.status}`);
      return;
    }

    lastResponse = data;
    lastText = toPrettyText(data);

    // ✅ SIEMPRE mostrar algo
    renderPre(lastText || JSON.stringify(data, null, 2));
    setStatus("Listo ✅");

  }catch(e){
    lastResponse = null;
    lastText = "";
    setStatus("Error ❌", true);
    renderPre(String(e?.message || e));
  }finally{
    btnGenerate.disabled = false;
  }
}

/*************************
 * COPY / TXT
 *************************/
btnCopy.addEventListener("click", async () => {
  if(!lastText){
    alert("Primero genera algo");
    return;
  }
  await navigator.clipboard.writeText(lastText);
  setStatus("Copiado ✅");
});

btnTxt.addEventListener("click", () => {
  if(!lastText){
    alert("Primero genera algo");
    return;
  }

  const blob = new Blob([lastText], {type:"text/plain;charset=utf-8"});
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "kev-notes.txt";
  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);
  setStatus("TXT descargado ✅");
});

/*************************
 * PDF (exporta el lastText)
 *************************/
btnPdf.addEventListener("click", () => {
  if(!lastText){
    alert("Primero genera algo");
    return;
  }

  if(!window.jspdf){
    alert("jsPDF no cargó. Revisa el script en index.html");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:"pt", format:"a4" });

  const margin = 40;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - margin*2;

  let y = margin;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  const head = `Kev Notes IA — ${modeEl.value}`;
  y = writeWrapped(doc, head, margin, y, maxW, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const meta = `Materia: ${subjectEl.value || "—"}    Tema: ${topicEl.value || "—"}    Nivel: ${levelEl.value}`;
  y = writeWrapped(doc, meta, margin, y, maxW, 14);

  y += 6;
  doc.setDrawColor(10,124,255);
  doc.line(margin, y, pageW - margin, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);

  const lines = doc.splitTextToSize(lastText, maxW);
  for (const line of lines){
    if (y > pageH - margin){
      doc.addPage();
      y = margin;
    }
    doc.text(line, margin, y);
    y += 14;
  }

  doc.save("kev-notes.pdf");
  setStatus("PDF listo ✅");
});

function writeWrapped(doc, text, x, y, maxW, lineH){
  const lines = doc.splitTextToSize(text, maxW);
  for (const line of lines){
    doc.text(line, x, y);
    y += lineH;
  }
  return y;
}

/*************************
 * CLEAR
 *************************/
btnClear.addEventListener("click", () => {
  notesEl.value = "";
  subjectEl.value = "";
  topicEl.value = "";
  modeEl.value = "FLASHCARDS";
  levelEl.value = "normal";
  lastResponse = null;
  lastText = "";
  setStatus("Listo ✅");
  renderPre("Listo.");
});

/*************************
 * INIT
 *************************/
console.log("APP.JS CARGADO ✔");
setStatus("Listo ✅");
renderPre("Elige un modo y presiona Generar.");
btnGenerate.addEventListener("click", generate);