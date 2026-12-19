async function sampleColors(file) {
  if(!file || file.size>5*1024*1024 || !["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("INVALID_IMAGE");
  const bitmap=await createImageBitmap(file,{resizeWidth:4,resizeHeight:4,resizeQuality:"high"});
  try {
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=4;
    const context=canvas.getContext("2d");
    context.fillStyle="white";
    context.fillRect(0,0,4,4);
    context.drawImage(bitmap,0,0,4,4);
    return Array.from(context.getImageData(0,0,4,4).data).filter((_,i)=>i%4!==3);
  } finally {
    bitmap.close();
  }
}

function photoSearch({api,content,el,productCard}) {
  const form=el("form");
  form.className="studio-card";
  const label=el("label","Kiyim surati");
  const input=el("input");
  input.type="file";
  input.required=true;
  input.accept="image/jpeg,image/png,image/webp";
  label.append(input);
  const search=el("button","O‘xshash ranglarni topish");
  const feedback=el("p");
  feedback.setAttribute("role","status");
  const results=el("section");
  form.append(el("h2","Surat bo‘yicha qidirish"),label,
    el("p","JPG, PNG yoki WebP, 5 MB gacha. Serverga suratdagi 16 hududning ranglari yuboriladi."),search,feedback);
  form.onsubmit=async event=>{
    event.preventDefault();
    if(search.disabled)return;
    search.disabled=input.disabled=true;
    results.replaceChildren();
    feedback.textContent="Ranglar solishtirilmoqda…";
    try {
      const features=await sampleColors(input.files[0]);
      const products=await api("catalog/visual","POST",{features});
      feedback.textContent=products.length?"Rangi yaqin mahsulotlar":"Katalogda suratli mahsulot topilmadi.";
      results.replaceChildren(...products.map(productCard));
    } catch(error) {
      feedback.textContent=error instanceof DOMException || error.message==="INVALID_IMAGE"
        ?"Surat formati va hajmini tekshiring.":"Qidiruvni bajarib bo‘lmadi. Qayta urinib ko‘ring.";
    } finally {
      search.disabled=input.disabled=false;
    }
  };
  content.append(form,results);
}

export async function fashionAssistant({api,content,el,status,productCard}) {
  content.classList.add("studio-content");
  if (!sessionStorage.getItem("access")) {
    const login=el("a","Maslahat olish uchun profilga kiring");
    login.href="#profile";
    const invite=el("div");
    invite.className="studio-card";
    invite.append(el("h2","Surat bo‘yicha qidirish va uslub maslahati"),el("p","Kiyim suratini tanlang yoki qayerga borishingizni yozing. Katalogdan mos liboslarni topishga yordam beramiz."),login);
    content.append(invite);
    return;
  }
  photoSearch({api,content,el,productCard});
  const config=await api("assistant");
  if (config.local===true) {
    const form=el("form");
    form.className="studio-card studio-advisor";
    const label=el("label","Qanday kiyim tanlamoqchisiz?");
    const prompt=el("textarea");
    prompt.required=true;
    prompt.maxLength=2000;
    prompt.rows=5;
    prompt.placeholder="Masalan, kuzgi sayrga nima kiysam bo‘ladi?";
    label.append(prompt);
    const submit=el("button","Maslahat olish");
    const answer=el("article");
    answer.className="studio-answer";
    answer.hidden=true;
    answer.setAttribute("aria-live","polite");
    form.append(el("h2","Uslub bo‘yicha mahalliy maslahat"),label,submit);
    form.onsubmit=event=>{
      event.preventDefault();
      const q=prompt.value.toLocaleLowerCase("uz");
      const lines=["Mahalliy qoidalarga asoslangan maslahat (so‘rovingiz serverga yuborilmaydi)."];
      const tokens=q.split(/[^a-z'‘’ʻ]+/u);
      const has=(...words)=>words.some(word=>tokens.some(token=>token===word || (word.length>3 && token.startsWith(word))));
      if (has("yomg'ir","yomg‘ir","yomgir","yomg'irli","rain")) lines.push("Yomg‘irli kunda suv o‘tkazmaydigan trench yoki yengil kurtka, tez quriydigan shim va sirpanmaydigan yopiq oyoq kiyim tanlang; soyabon oling.");
      else if (has("qish","sovuq","qor","winter")) lines.push("Sovuqda qatlamlab kiying: termoko‘ylak, jun sviter va uzun palto. To‘q rangli shim, issiq etik, sharf va qo‘lqop bilan uyg‘unlashtiring.");
      else if (has("yoz","issiq","summer")) lines.push("Issiq havoda paxta yoki zig‘ir matoli och rangli ko‘ylak, keng shim yoki yubka kiying; qulay sandal va quyoshdan himoya qiluvchi bosh kiyim qo‘shing.");
      else if (has("bahor","kuz","salqin")) lines.push("O‘zgaruvchan havoda futbolka yoki yupqa ko‘ylak ustidan kardigan/trench kiying. To‘g‘ri bichimli jinsi va qulay krossovka mos tushadi.");
      if (has("ish","ofis","uchrashuv","intervyu")) lines.push("Ish yoki uchrashuv uchun: oq ko‘ylak + to‘q ko‘k blazer + kulrang shim, soddaroq kamar va toza loafer. Rasmiylikni aksessuarni kamaytirib saqlang.");
      else if (has("to'y","to‘y","bazm","marosim","tadbir")) lines.push("Tadbirga: bir rangli ko‘ylak yoki kostyumni nozik metall aksessuar va klassik tufli bilan kiying. Taklifnomadagi dress-kodni tekshiring.");
      else if (has("sayr","kundalik","do'st","do‘st","har kuni")) lines.push("Kundalik sayrga: oq futbolka + ko‘k jinsi + bej overshirt, oq krossovka va kichik sumka — qulay, ranglari oson moslashadi.");
      if (has("qora")) lines.push("Qora kiyimga oq, kulrang, bordo yoki bej ranglar yaxshi qo‘shiladi; umumiy ko‘rinishda 2–3 asosiy rang bilan cheklaning.");
      else if (has("ko'k","ko‘k","kok","navy")) lines.push("Ko‘k kiyimni oq yoki bej bilan yengillashtiring; jigarrang kamar va oyoq kiyim iliq kontrast beradi.");
      else if (has("yashil")) lines.push("Yashil rang bej, oq va jigarrang bilan uyg‘un. Bitta yorqin rangni asosiy detal qilib qoldiring.");
      else if (has("rang","moslashtir","kombin")) lines.push("Oson rang uyg‘unligi: bej + oq + denim ko‘k. Rang tanlashda bittasini asosiy, qolganlarini neytral qiling.");
      if (lines.length===1) lines.push("Savolda fasl yoki ob-havo, qayerga borishingiz va yoqtirgan rangingizni ayting. Hozircha universal tanlov: oq ko‘ylak, to‘q ko‘k jinsi, bej ustki kiyim va toza krossovka.");
      answer.replaceChildren(...lines.map(line=>el("p",line)));
      answer.hidden=false;
      status.textContent="";
    };
    content.append(form,answer);
    return;
  }
  if (!config.enabled) {
    content.append(el("p","Kiyim bo‘yicha AI maslahatchi hozircha ulanmagan."));
    return;
  }
  const form=el("form");
  form.className="studio-card studio-advisor";
  const label=el("label","Qanday kiyim tanlamoqchisiz?");
  const prompt=el("textarea");
  prompt.required=true;
  prompt.maxLength=2000;
  prompt.rows=5;
  prompt.placeholder="Masalan, bahorgi tadbirga ko‘k kostyum bilan nima kiysam bo‘ladi?";
  label.append(prompt);
  const provider=config.provider==="openai"?"OpenAI":"Anthropic";
  const consent=el("label","Savolim "+provider+" xizmatiga yuborilishiga roziman.");
  const checkbox=el("input");
  checkbox.type="checkbox";
  checkbox.required=true;
  consent.prepend(checkbox);
  const submit=el("button","Maslahat olish");
  const answer=el("article");
  answer.className="studio-answer";
  answer.hidden=true;
  answer.setAttribute("aria-live","polite");
  form.append(el("h2","Uslub bo‘yicha maslahat"),label,el("p","Shaxsiy ma’lumotlarni yozmang. Kuniga 10 ta urinish."),consent,submit);
  form.onsubmit=async event=>{
    event.preventDefault();
    if (submit.disabled || !prompt.value.trim() || !checkbox.checked) return;
    submit.disabled=true;
    answer.hidden=true;
    status.textContent="Javob tayyorlanmoqda…";
    try {
      const result=await api("assistant","POST",{prompt:prompt.value.trim(),provider:config.provider,transferConsent:true});
      answer.replaceChildren(...result.text.split("\n").filter(Boolean).map(line=>el("p",line)));
      answer.hidden=false;
      if (form.isConnected) status.textContent="";
    } catch (error) {
      if (!form.isConnected) return;
      if (error.message==="AI_DAILY_LIMIT") {
        status.textContent="Bugungi urinishlar tugadi. Ertaga qayta urinib ko‘ring.";
      } else if (error.message==="AI_PROVIDER_QUOTA_EXHAUSTED") {
        status.textContent="AI xizmati kvotasi tugagan. Maslahatchi vaqtincha ishlamayapti.";
      } else {
        status.textContent="Maslahatchi hozir javob bera olmadi. Keyinroq qayta urinib ko‘ring.";
      }
    } finally {
      checkbox.checked=false;
      submit.disabled=false;
    }
  };
  content.append(form,answer);
}
