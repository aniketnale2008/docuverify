const fileInput = document.getElementById("fileInput");
const dropzone = document.getElementById("dropzone");
const fileMeta = document.getElementById("fileMeta");
const docText = document.getElementById("docText");
const expectedHashInput = document.getElementById("expectedHash");
const btnVerify = document.getElementById("btnVerify");
const btnSampleClean = document.getElementById("btnSampleClean");
const btnSampleTampered = document.getElementById("btnSampleTampered");

const statusPill = document.getElementById("statusPill");
const trustScoreEl = document.getElementById("trustScore");
const computedHashEl = document.getElementById("computedHash");
const findingsList = document.getElementById("findingsList");

let uploadedFileInfo = null;

const CLEAN_SAMPLE = `OFFER LETTER
Ref ID: VT-2026-8841
Company: VayuTech Systems Pvt. Ltd.
Role: Junior Software Engineer
Annual CTC: INR 6,50,000
Joining Date: 05 Jan 2027
Issued By: HR Operations (hr@vayutech.example)`;

const TAMPERED_SAMPLE = `OFFER LETTER
Ref ID: VT-2026-8841 (EDITED)
Company: VayuTech Systems Pvt. Ltd.
Role: Senior Software Engineer
Annual CTC: INR 24,50,000
Joining Date: 05 Jan 2027
Issued By: HR Operations (hr@vayutech.example)`;

async function sha256Hex(message) {
  const encoder = new TextEncoder();
  const data = encoder.encode(message.trim());
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function handleFile(file) {
  if (!file) return;
  uploadedFileInfo = {
    name: file.name,
    size: file.size,
    type: file.type || "unknown",
    lastModified: new Date(file.lastModified).toISOString()
  };
  fileMeta.textContent = `Loaded: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;

  if (file.type.startsWith("text/") || file.name.endsWith(".txt") || file.name.endsWith(".json")) {
    const reader = new FileReader();
    reader.onload = (e) => {
      docText.value = e.target.result;
    };
    reader.readAsText(file);
  } else if (!docText.value.trim()) {
    docText.value = `Uploaded File: ${file.name}\nMIME Type: ${uploadedFileInfo.type}\nSize Bytes: ${file.size}\nNote: Binary/PDF/Image uploaded — add extracted text above for deep clause analysis.`;
  }
}

fileInput.addEventListener("change", (e) => handleFile(e.target.files[0]));

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.style.borderColor = "#38bdf8";
});

dropzone.addEventListener("dragleave", () => {
  dropzone.style.borderColor = "#27355c";
});

dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.style.borderColor = "#27355c";
  if (e.dataTransfer.files.length) {
    fileInput.files = e.dataTransfer.files;
    handleFile(e.dataTransfer.files[0]);
  }
});

btnSampleClean.addEventListener("click", () => {
  uploadedFileInfo = null;
  fileMeta.textContent = "Loaded preset: Clean Offer Letter";
  docText.value = CLEAN_SAMPLE;
  expectedHashInput.value = "";
  runVerification();
});

btnSampleTampered.addEventListener("click", () => {
  uploadedFileInfo = null;
  fileMeta.textContent = "Loaded preset: Altered Offer Letter";
  docText.value = TAMPERED_SAMPLE;
  expectedHashInput.value = "";
  runVerification();
});

async function runVerification() {
  const content = docText.value.trim();
  if (!content) {
    alert("Please paste document text, upload a file, or click a sample button first.");
    return;
  }

  const hash = await sha256Hex(content);
  computedHashEl.textContent = hash;

  let score = 95;
  const findings = [];

  // Check 1: Explicit tampering markers or CTC spike patterns
  if (/\(edited\)|modified|tampered|fake/i.test(content)) {
    score -= 45;
    findings.push({
      level: "bad",
      text: "Explicit modification marker detected inside document text."
    });
  }

  const ctcMatch = content.match(/(?:CTC|Salary|Compensation)[^\n\r]*?([0-9]{1,2},[0-9]{2},[0-9]{3})/i);
  if (ctcMatch) {
    const numericCtc = Number(ctcMatch[1].replace(/,/g, ""));
    if (numericCtc >= 1800000 && /junior|intern|trainee/i.test(content)) {
      score -= 30;
      findings.push({
        level: "bad",
        text: `Role/CTC mismatch: Entry-level/junior role lists high compensation (${ctcMatch[1]}).`
      });
    }
  }

  // Check 2: Reference ID presence
  if (!/ref\s*id|reference\s*(no|id)|cert(ificate)?\s*(no|id)/i.test(content)) {
    score -= 15;
    findings.push({
      level: "warn",
      text: "No standard Reference or Certificate ID found in document text."
    });
  } else {
    findings.push({
      level: "good",
      text: "Document reference identifier format detected."
    });
  }

  // Check 3: Expected hash comparison if provided
  const expected = expectedHashInput.value.trim().toLowerCase();
  if (expected) {
    if (expected === hash) {
      score = Math.min(100, score + 5);
      findings.push({
        level: "good",
        text: "Exact SHA-256 cryptographic match with registered issuer hash."
      });
    } else {
      score -= 50;
      findings.push({
        level: "bad",
        text: "SHA-256 mismatch: Document content differs from the registered issuer hash."
      });
    }
  }

  // Check 4: Uploaded file metadata checks
  if (uploadedFileInfo) {
    if (uploadedFileInfo.size === 0) {
      score -= 40;
      findings.push({
        level: "bad",
        text: "Uploaded file is 0 bytes (corrupted or empty container)."
      });
    } else {
      findings.push({
        level: "good",
        text: `Inspected file "${uploadedFileInfo.name}" (${uploadedFileInfo.type}).`
      });
    }
  }

  score = Math.max(0, Math.min(100, score));
  trustScoreEl.textContent = `${score} / 100`;

  statusPill.className = "pill";
  if (score >= 80) {
    statusPill.classList.add("verified");
    statusPill.textContent = "Likely Authentic";
  } else if (score >= 50) {
    statusPill.classList.add("warning");
    statusPill.textContent = "Needs Review";
  } else {
    statusPill.classList.add("tampered");
    statusPill.textContent = "Tampering Suspected";
  }

  findingsList.innerHTML = findings
    .map((f) => `<li class="finding-item ${f.level}">${f.text}</li>`)
    .join("");
}

btnVerify.addEventListener("click", runVerification);