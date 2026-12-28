import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = process.cwd();
const outDir = path.join(root, 'eksport');
fs.mkdirSync(outDir, { recursive: true });

const b64 = (p) => fs.readFileSync(p).toString('base64');
const font = (f) => `data:font/woff2;base64,${b64(path.join(root, 'public/fonts', f))}`;
const img = (f) => `data:image/jpeg;base64,${b64(path.join('/tmp/report_img', f))}`;

const latin = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const latinExt = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF';

const css = `
@font-face{font-family:'Cormorant Garamond';src:url(${font('CormorantGaramond-600-latin-ext.woff2')}) format('woff2');font-weight:600;font-display:block;unicode-range:${latinExt}}
@font-face{font-family:'Cormorant Garamond';src:url(${font('CormorantGaramond-600-latin.woff2')}) format('woff2');font-weight:600;font-display:block;unicode-range:${latin}}
@font-face{font-family:'Inter';src:url(${font('Inter-300-latin-ext.woff2')}) format('woff2');font-weight:300;font-display:block;unicode-range:${latinExt}}
@font-face{font-family:'Inter';src:url(${font('Inter-300-latin.woff2')}) format('woff2');font-weight:300;font-display:block;unicode-range:${latin}}
@font-face{font-family:'Inter';src:url(${font('Inter-400-latin-ext.woff2')}) format('woff2');font-weight:400;font-display:block;unicode-range:${latinExt}}
@font-face{font-family:'Inter';src:url(${font('Inter-400-latin.woff2')}) format('woff2');font-weight:400;font-display:block;unicode-range:${latin}}
@font-face{font-family:'Inter';src:url(${font('Inter-500-latin-ext.woff2')}) format('woff2');font-weight:500;font-display:block;unicode-range:${latinExt}}
@font-face{font-family:'Inter';src:url(${font('Inter-500-latin.woff2')}) format('woff2');font-weight:500;font-display:block;unicode-range:${latin}}

@page { size: A4; margin: 0; }
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:'Inter',-apple-system,'Helvetica Neue',Arial,sans-serif;color:#172230;background:#e9e3d8;-webkit-print-color-adjust:exact;print-color-adjust:exact}
p{margin:0 0 3.2mm}
.page{position:relative;width:210mm;height:296.8mm;overflow:hidden;background:#fbf8f1;break-after:page}
.page:last-child{break-after:auto}
.pad{padding:22mm 17mm 17mm}
.page-head{position:absolute;top:9mm;left:17mm;right:17mm;display:flex;justify-content:space-between;align-items:center;font:500 6.4pt 'Inter';letter-spacing:.16em;text-transform:uppercase;color:#8a8377}
.page-head:after{content:'';position:absolute;left:0;right:0;bottom:-3mm;height:.25mm;background:#d9d0c1}
.page-foot{position:absolute;bottom:8mm;left:17mm;right:17mm;display:flex;justify-content:space-between;font:400 6.4pt 'Inter';letter-spacing:.08em;color:#948b7d}
.kicker{font:500 7.2pt 'Inter';letter-spacing:.18em;text-transform:uppercase;color:#b26a35;margin-bottom:3mm}
h2{font:600 27pt/1.06 'Cormorant Garamond',Georgia,serif;color:#122033;margin:0 0 5mm;letter-spacing:-.01em}
.lead{font:400 11.2pt/1.52 'Inter';color:#28384a;margin-bottom:3.6mm}
.body{font:400 9.2pt/1.55 'Inter';color:#3c4a5a}
.small{font:400 8pt/1.45 'Inter';color:#6b7583}
.mono{font:500 7.2pt/1.5 'SFMono-Regular',Menlo,Consolas,monospace;color:#33465c}
.accent{color:#b26a35}
.fig{margin:0}
.fig img{display:block;width:100%;object-fit:cover;border-radius:1.6mm;border:.3mm solid rgba(18,32,51,.12)}
.fig figcaption{font:400 7.1pt/1.45 'Inter';color:#737b87;margin-top:2mm}
.wide img{height:90mm}
.overview img{height:68mm}
.two{display:flex;gap:8mm}
.two > *{min-width:0}
.col{flex:1}
.half{width:86mm}

.stats{display:flex;gap:0;margin:6mm 0 7mm;border-top:.3mm solid #d9d0c1;border-bottom:.3mm solid #d9d0c1}
.stat{flex:1;padding:4mm 3mm 3.5mm;border-right:.3mm solid #e4dbcb}
.stat:last-child{border-right:0}
.stat b{display:block;font:600 22pt/1 'Cormorant Garamond',Georgia,serif;color:#122033}
.stat span{display:block;font:500 6.3pt 'Inter';letter-spacing:.13em;text-transform:uppercase;color:#8b8172;margin-top:1.6mm}

.status-card{background:#122033;color:#eee7d9;border-radius:2mm;padding:5mm 6mm;display:flex;gap:6mm;align-items:flex-start}
.status-card .badge{font:500 6.4pt 'Inter';letter-spacing:.14em;text-transform:uppercase;color:#0e1a2a;background:#8fd3a8;border-radius:20mm;padding:1.4mm 3mm;white-space:nowrap}
.status-card p{margin:0;font:400 8.4pt/1.5 'Inter';color:#cfd7df}
.status-card b{color:#f5ecdc;font-weight:500}

table{width:100%;border-collapse:collapse}
.table{font:400 8.2pt/1.4 'Inter';color:#3b4a5b}
.table td{padding:2.3mm 0;border-bottom:.25mm solid #e2d9c9;vertical-align:top}
.table td:first-child{width:35mm;font-weight:500;color:#172536}
.table td:last-child{width:27mm;text-align:right;font:500 6.2pt 'Inter';letter-spacing:.1em;text-transform:uppercase;color:#2f7d5a;white-space:nowrap}
.table tr:last-child td{border-bottom:0}
.table .off{color:#a06a46}

.callout{background:#f2ebdd;border-left:1mm solid #c98a51;border-radius:0 1.5mm 1.5mm 0;padding:4.5mm 5.5mm}
.callout h3{font:500 7pt 'Inter';letter-spacing:.14em;text-transform:uppercase;color:#9d6334;margin:0 0 2.6mm}
.callout ul{margin:0;padding:0 0 0 4mm}
.callout li{font:400 8.1pt/1.5 'Inter';color:#3d4a58;margin-bottom:1.3mm}
.callout li:last-child{margin-bottom:0}

.steps{counter-reset:s;margin:0;padding:0;list-style:none}
.steps li{position:relative;padding:0 0 5mm 12mm;border-left:.3mm solid #ddcfba;margin-left:3.5mm}
.steps li:last-child{border-left-color:transparent;padding-bottom:0}
.steps li:before{counter-increment:s;content:counter(s);position:absolute;left:-3.6mm;top:-.4mm;width:7mm;height:7mm;border-radius:50%;background:#122033;color:#f5ecdc;font:600 8pt 'Inter';display:flex;align-items:center;justify-content:center}
.steps b{display:block;font:500 8.6pt 'Inter';color:#172536;margin-bottom:1.2mm}
.steps span{display:block;font:400 8.2pt/1.5 'Inter';color:#536173}

.minimap-box{background:#0d1826;border-radius:2mm;padding:3.2mm;display:flex;gap:4mm;align-items:center;margin-top:5mm}
.minimap-box img{width:47mm;height:47mm;object-fit:cover;border-radius:1.2mm;display:block}
.minimap-box .caption{font:400 7pt/1.45 'Inter';color:#aeb9c5}
.minimap-box .caption b{display:block;color:#eee7d9;font:500 7.6pt 'Inter';margin-bottom:1.5mm}

.measure{display:flex;gap:4mm;margin-top:5mm}
.measure div{flex:1;background:#f2ebdd;border-radius:1.5mm;padding:3.6mm 4mm}
.measure b{display:block;font:500 6.2pt 'Inter';letter-spacing:.12em;text-transform:uppercase;color:#9d6334;margin-bottom:1.5mm}
.measure span{display:block;font:400 7.8pt/1.45 'Inter';color:#405061}

.tech td{padding:2mm 0;font-size:8pt}
.tech td:first-child{width:32mm}
.tech td:last-child{width:auto;text-align:left;font:400 8pt 'Inter';letter-spacing:0;text-transform:none;color:#3b4a5b}
.pipeline{margin-top:6mm;border-top:.3mm solid #d9d0c1;padding-top:4mm}
.pipeline-k{font:500 6.4pt 'Inter';letter-spacing:.14em;text-transform:uppercase;color:#9d6334;margin-bottom:3mm}
.pipe{display:flex;gap:3mm}
.pipe>div{flex:1;background:#f2ebdd;border-radius:1.5mm;padding:3.2mm 3.6mm}
.pipe b{display:block;font:600 14pt/1 'Cormorant Garamond',Georgia,serif;color:#c98a51;margin-bottom:1.2mm}
.pipe strong{display:block;font:500 8pt 'Inter';color:#172536;margin-bottom:1mm}
.pipe span{display:block;font:400 6.9pt/1.45 'Inter';color:#536173}
.closing{margin-top:7mm;border-top:.3mm solid #d9d0c1;padding-top:4mm}
.closing .k{font:500 6.3pt 'Inter';letter-spacing:.15em;text-transform:uppercase;color:#9d6334;margin-bottom:2mm}
.closing p{font:600 17pt/1.3 'Cormorant Garamond',Georgia,serif;color:#122033;margin:0}
.note{font:400 7.6pt/1.5 'Inter';color:#6d7886;margin-top:3mm}

.run-box{background:#122033;color:#eee7d9;border-radius:2mm;padding:6mm 7mm;margin-bottom:6mm}
.run-box .k{font:500 6.3pt 'Inter';letter-spacing:.16em;text-transform:uppercase;color:#d9a36d;margin-bottom:2.5mm}
.run-box ol{margin:0;padding:0 0 0 4.5mm}
.run-box li{font:400 9pt/1.7 'Inter';color:#e7dfd1;margin-bottom:1mm}
.run-box code{font:500 8.2pt 'SFMono-Regular',Menlo,monospace;color:#ffd9a8;background:rgba(255,255,255,.08);padding:.6mm 1.4mm;border-radius:1mm}

.controls td{padding:1.8mm 0;border-bottom:.25mm solid #e2d9c9;font:400 8pt 'Inter';color:#425160}
.controls td:first-child{width:35mm;font-weight:500;color:#172536}
.controls tr:last-child td{border-bottom:0}
.controls kbd{font:500 7pt 'SFMono-Regular',Menlo,monospace;background:#f0e8da;border:.25mm solid #d8cbb8;border-radius:1mm;padding:.7mm 1.4mm;color:#33465c}

.english{background:#f2ebdd;border-radius:2mm;padding:5mm 6mm;margin-top:5mm}
.english .k{font:500 6.3pt 'Inter';letter-spacing:.15em;text-transform:uppercase;color:#9d6334;margin-bottom:2mm}
.english p{font:400 8pt/1.55 'Inter';color:#445262;margin:0}

.cover{background:#07101d}
.cover-img{position:absolute;top:0;left:0;width:100%;height:130mm;object-fit:cover;object-position:center}
.cover-shade{position:absolute;top:0;left:0;right:0;height:130mm;background:linear-gradient(180deg,rgba(4,9,16,.66) 0%,rgba(4,9,16,.02) 26%,rgba(4,9,16,.04) 66%,#07101d 100%)}
.cover-top{position:absolute;top:13mm;left:16mm;right:16mm;display:flex;justify-content:space-between;color:#e8e0d2;font:500 6.8pt 'Inter';letter-spacing:.2em;text-transform:uppercase}
.cover-bottom{position:absolute;left:16mm;right:16mm;top:145mm;bottom:14mm;display:flex;flex-direction:column;color:#f5eddf}
.cover-kicker{font:500 7pt 'Inter';letter-spacing:.2em;text-transform:uppercase;color:#dca46d;margin-bottom:2.5mm}
.cover h1{font:600 40pt/1 'Cormorant Garamond',Georgia,serif;margin:0 0 3mm;letter-spacing:-.015em;color:#fbf4e8}
.cover-sub{font:400 11pt/1.45 'Inter';color:#cdd5dd;margin:0 0 4mm}
.cover-intro{font:400 9pt/1.55 'Inter';color:#aeb9c4;margin:0 0 5mm;max-width:118mm}
.cover-toc{display:grid;grid-template-columns:1fr 1fr;gap:1.6mm 12mm;max-width:155mm;margin:0 0 5mm}
.cover-toc span{display:flex;justify-content:space-between;gap:4mm;font:400 7.5pt/1.2 'Inter';color:#aeb9c4;border-bottom:.2mm solid rgba(255,255,255,.08);padding-bottom:1.3mm}
.cover-toc b{font-weight:500;color:#e7dfd1}
.cover-toc i{font-style:normal;color:#dca46d;font-weight:500}
.cover-status{display:inline-flex;align-self:flex-start;align-items:center;gap:2mm;background:rgba(143,211,168,.10);border:.25mm solid rgba(143,211,168,.32);color:#b9e8c9;border-radius:20mm;padding:1.7mm 3.5mm;font:500 6.5pt 'Inter';letter-spacing:.12em;text-transform:uppercase;margin-bottom:5mm}
.cover-status:before{content:'';width:1.3mm;height:1.3mm;border-radius:50%;background:#8fd3a8}
.cover-quote{font:600 15pt/1.35 'Cormorant Garamond',Georgia,serif;color:#9fabb9;margin:2mm 0 0;max-width:130mm}
.cover-rule{height:.35mm;background:linear-gradient(90deg,#c98a51,rgba(201,138,81,0));margin-bottom:3.5mm;width:80mm}
.cover-meta{display:flex;gap:7mm;margin-top:auto;font:500 6.6pt 'Inter';letter-spacing:.12em;text-transform:uppercase;color:#aeb9c4}
.cover-meta span:before{content:'';display:inline-block;width:1.2mm;height:1.2mm;background:#c98a51;border-radius:50%;margin-right:2mm;vertical-align:middle}
`;

const head = (n) => `<div class="page-head"><span>Nocna Poczta · raport statusu</span><span>${String(n).padStart(2, '0')} / 07</span></div>`;
const foot = (n) => `<div class="page-foot"><span>Dread Thorn Studio · 2026</span><span>26.12.2026</span><span>${String(n).padStart(2, '0')}</span></div>`;

const html = `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><title>Nocna Poczta — raport statusu</title><style>${css}</style></head>
<body>

<!-- 01 COVER -->
<section class="page cover">
  <img class="cover-img" src="${img('cover.jpg')}" alt="Ekran tytułowy Nocnej Poczty">
  <div class="cover-shade"></div>
  <div class="cover-top"><span>Dread Thorn Studio</span><span>26.12.2026</span></div>
  <div class="cover-bottom">
    <div class="cover-kicker">Nocna Poczta · gra przeglądarkowa 3D</div>
    <h1>Raport statusu</h1>
    <p class="cover-sub">Zimowa noc, górska wioska, osiem paczek.</p>
    <p class="cover-intro">Co jest gotowe, co zostało sprawdzone i co jeszcze warto poprawić. Krótki raport z działającego build 1.0 — bez marketingowej otoczki.</p>
    <div class="cover-rule"></div>
    <div class="cover-toc">
      <span><b>01 Czym jest gra</b><i>2</i></span>
      <span><b>02 Co jest gotowe</b><i>3</i></span>
      <span><b>03 Dostawy i wskaźniki</b><i>4</i></span>
      <span><b>04 Jazda i detale</b><i>5</i></span>
      <span><b>05 Technikalia</b><i>6</i></span>
      <span><b>06 Uruchomienie</b><i>7</i></span>
    </div>
    <div class="cover-status">Build 1.0 · gotowy do pokazania</div>
    <div class="cover-quote">„Wioska śpi. Zostań jeszcze chwilę.”</div>
    <div class="cover-meta"><span>Wersja 1.0</span><span>Build 26.12.2026</span><span>PL / EN</span><span>Offline</span></div>
  </div>
</section>

<!-- 02 WHAT IT IS -->
<section class="page">
  ${head(2)}
  <div class="pad">
    <div class="kicker">01 · Czym jest Nocna Poczta</div>
    <h2>Zimowa noc, górska wioska,<br>osiem paczek.</h2>
    <p class="lead">Nocna Poczta to krótka, stylizowana gra 3D o rozwożeniu paczek w górskiej wiosce. Noc, śnieg, ciepłe okna i mały Fiat 125p Kombi. Bez pośpiechu, bez walki, bez licznika czasu — tylko ty, droga i osiem adresów.</p>
    <p class="body">Grasz w przeglądarce. Podjeżdżasz pod zieloną strzałkę, zatrzymujesz się, paczka leci do skrzynki, a w oknach zapalają się światła. Po ósmej dostawie wioska zostaje otwarta do swobodnej jazdy. Interfejs działa po polsku i angielsku.</p>
    <div class="stats">
      <div class="stat"><b>8</b><span>paczek</span></div>
      <div class="stat"><b>29</b><span>domów</span></div>
      <div class="stat"><b>992</b><span>drzewa</span></div>
      <div class="stat"><b>1,1</b><span>km trasy</span></div>
      <div class="stat"><b>59</b><span>fps</span></div>
    </div>
    <div class="status-card">
      <span class="badge">Build 1.0</span>
      <p><b>Status: gotowy do pokazania.</b> Pełna pętla działa: tytuł → jazda → osiem dostaw → finał → swobodna jazda. To nie jest finalne wydanie komercyjne — lista ograniczeń i poprawek jest na stronie 6.</p>
    </div>
    <figure class="fig wide" style="margin-top:6mm">
      <img src="${img('wide.jpg')}" alt="Widok z jazdy przez wioskę">
      <figcaption>Widok z jazdy: droga przez wioskę, ciepłe okna i HUD z bieżącym adresem. Cel: Dom Kowalskich, 45 m.</figcaption>
    </figure>
  </div>
  ${foot(2)}
</section>

<!-- 03 READY -->
<section class="page">
  ${head(3)}
  <div class="pad">
    <div class="kicker">02 · Stan na 26 grudnia 2026</div>
    <h2>Co jest już gotowe.</h2>
    <p class="body" style="margin-bottom:5mm">Każdy punkt poniżej został sprawdzony w działającej grze — nie tylko w kodzie. Zrzuty i pomiary są w dalszej części raportu.</p>
    <figure class="fig overview" style="margin-bottom:4mm">
      <img src="${img('overview.jpg')}" alt="Wioska z lotu ptaka">
      <figcaption>Wioska z lotu ptaka. Pętla drogi ma 1,1 km; kościół, staw i 29 domów.</figcaption>
    </figure>
    <table class="table">
      <tr><td>Świat i klimat</td><td>29 domów, kościół, las, staw, góry, śnieg, girlandy, dym z kominów, animowane proporczyki.</td><td>Gotowe</td></tr>
      <tr><td>Auto</td><td>Fiat 125p Kombi (model GLB), światła mijania, światła stop, koła, cień kontaktowy.</td><td>Gotowe</td></tr>
      <tr><td>Jazda</td><td>WASD / strzałki, RWD, tylna oś zablokowana, większy skręt, ręczny zarzuca tyłem, cofanie obraca kamerę.</td><td>Gotowe</td></tr>
      <tr><td>Dostawy</td><td>8 adresów, zielona strzałka, animacja paczki, światła w oknach, finał.</td><td>Gotowe</td></tr>
      <tr><td>HUD</td><td>Cel, dystans, minimapa, prędkościomierz, podpowiedzi, pauza.</td><td>Gotowe</td></tr>
      <tr><td>Języki i ustawienia</td><td>Polski i angielski, przełącznik PL/EN, jakość obrazu, głośność.</td><td>Gotowe</td></tr>
      <tr><td>Dźwięk</td><td>Proceduralny silnik, wiatr, dzwonek; bez ścieżki muzycznej.</td><td>Gotowe</td></tr>
      <tr><td>Wydajność</td><td>59,3 fps przy 1920×1080 na M5; tryb Płynna / Ostra.</td><td>Gotowe</td></tr>
      <tr><td>Mobile i zapis</td><td>Brak sterowania dotykowego, gamepada i zapisu stanu; jedna sesja.</td><td class="off">Poza zakresem</td></tr>
    </table>
    <div class="callout" style="margin-top:6mm">
      <h3>Ostatnia iteracja — co zostało poprawione</h3>
      <ul>
        <li><b>Koła:</b> auto stoi na taśmie drogi, a nie w wykopie terenu; opony dotykają nawierzchni.</li>
        <li><b>Ślady:</b> ciemne tropy na śniegu, zanik 26 s, emisja przy zjeździe, ręcznym i poślizgu.</li>
        <li><b>Proporczyki:</b> naprawiony shader (aHang + uTime); tkanina naprawdę faluje.</li>
        <li><b>Zielona strzałka:</b> pierścień, wiązka i pętla z góry na skrzynkę; grot w dół.</li>
        <li><b>Dostawa:</b> paczka z poświatą leci do skrzynki; strzałka gaśnie, pojawia się następny adres.</li>
        <li><b>Minimapa:</b> 8 numerów, bieżący cel, auto i linia do celu; nazwy domów bez „undefined”.</li>
        <li><b>Bugfixy:</b> kamera z maski bez migotania; dwa osobne stożki świateł; strzałka opada grotem w dół; płynna jazda; auto i obiekty na lodzie; śnieg na dachu chatki; śnieg ma collider — pełny skan mapy 19 881 punktów, 0 zapadnięć.</li>
      </ul>
    </div>
  </div>
  ${foot(3)}
</section>

<!-- 04 DELIVERIES -->
<section class="page">
  ${head(4)}
  <div class="pad">
    <div class="kicker">03 · Dostawy i wskaźniki</div>
    <h2>Zielona strzałka prowadzi.<br>Paczka leci.</h2>
    <div class="two">
      <div class="col">
        <ol class="steps">
          <li><b>Znajdź adres</b><span>Zielona strzałka stoi nad skrzynką i w pętli jedzie od dołu do góry. Wokół niej pulsuje pierścień na śniegu.</span></li>
          <li><b>Podjedź</b><span>HUD pokazuje nazwę, dystans i zieloną strzałkę. Minimapa prowadzi zieloną kreską do celu.</span></li>
          <li><b>Zatrzymaj się</b><span>Prędkość poniżej 0,55 m/s i dystans poniżej 5,4 m. Paczka z kokardą i poświatą leci z bagażnika do skrzynki; sypią się iskry i dzwoni dzwonek.</span></li>
          <li><b>Jedź dalej</b><span>Strzałka gaśnie, w oknach zapalają się światła, a po chwili pojawia się następny adres. Minimapa przesuwa zielony punkt.</span></li>
        </ol>
        <div class="minimap-box">
          <img src="${img('minimap.jpg')}" alt="Minimapa">
          <div class="caption"><b>Minimapa</b>Pętla drogi, staw, 8 numerów. Zielony punkt to bieżący cel; bursztynowe czekają; pomarańczowy trójkąt to auto.</div>
        </div>
        <p class="mono" style="margin-top:5mm">TEST · delivered=1 · nextTarget=1 · beacon→następny dom · minimapa przesuwa cel</p>
      </div>
      <div class="col half">
        <figure class="fig" style="margin-bottom:5mm">
          <img src="${img('beacon.jpg')}" alt="Zielona strzałka nad skrzynką">
          <figcaption>Zielona strzałka nad skrzynką: pierścień, wiązka i unosząca się paczka. HUD pokazuje „Dom Kowalskich 84 m”.</figcaption>
        </figure>
        <figure class="fig">
          <img src="${img('deliver.jpg')}" alt="Paczka lecąca do skrzynki">
          <figcaption>Dostawa w trakcie: paczka z poświatą leci łukiem do skrzynki, a okna domu już się świecą.</figcaption>
        </figure>
      </div>
    </div>
    <div class="callout" style="margin-top:6mm">
      <h3>Zasada: zatrzymanie, nie przejazd</h3>
      <p class="small" style="margin:0">Dostawa nie odpala się od samego zbliżenia. Najpierw trzeba naprawdę stanąć — dopiero wtedy paczka leci, strzałka gaśnie i pojawia się następny adres. Dzięki temu wskaźnik ma sens.</p>
    </div>
  </div>
  ${foot(4)}
</section>

<!-- 05 DRIVING -->
<section class="page">
  ${head(5)}
  <div class="pad">
    <div class="kicker">04 · Jazda i detale</div>
    <h2>Koła na drodze.<br>Ślady na śniegu.</h2>
    <div class="two" style="margin-bottom:5mm">
      <figure class="fig col">
        <img src="${img('contact.jpg')}" alt="Koła na jezdni">
        <figcaption>Koła na taśmie drogi. Auto stoi na powierzchni jezdni, nie na wykopie terenu 20 cm niżej.</figcaption>
      </figure>
      <figure class="fig col">
        <img src="${img('skid_crop.jpg')}" alt="Ślady opon na śniegu">
        <figcaption>Ślady na śniegu po zjeździe z drogi. Dwa ciemne pasy, miękkie krawędzie, zanik 26 s.</figcaption>
      </figure>
    </div>
    <figure class="fig" style="margin-bottom:5mm">
      <img src="${img('flags.jpg')}" alt="Animowane proporczyki" style="height:66mm">
      <figcaption>Proporczyki nad drogą. Tkanina faluje w shaderze; dwa rendery w różnych chwilach różnią się (PSNR 25,9).</figcaption>
    </figure>
    <div class="measure">
      <div><b>Kontakt</b><span>car.y = groundAt = 10,88 m; promień koła 0,30 m. Bez prześwitu i bez zapadnięcia.</span></div>
      <div><b>Ślady</b><span>172 quady w teście; szerokość 0,38 m; emisja na śniegu, przy ręcznym i poślizgu.</span></div>
      <div><b>Proporczyki</b><span>Atrybut aHang 0→1 i czas w shaderze; PSNR 25,9 między klatkami t=0 i t=2.</span></div>
    </div>
    <p class="note">Ślady są celowo wyraźne. Szerokość 0,38 m jest większa niż opona 0,2 m — jeśli mają wyglądać subtelniej, wystarczy zwęzić pasy i zmniejszyć krycie.</p>
    <p class="note" style="margin-top:2.5mm"><b>Fizyka:</b> skręt do 37,8° (promień 4,1 m przy 4 m/s); napęd na tylną oś; ręczny w 0,8 s przy 12 m/s obraca auto o 76,5° i blokuje tylne koła; cofanie obraca kamerę o 180°. Wysokość drogi jest interpolowana, więc auto nie mikroskacze przy przyspieszaniu.</p>
  </div>
  ${foot(5)}
</section>

<!-- 06 TECH -->
<section class="page">
  ${head(6)}
  <div class="pad">
    <div class="kicker">05 · Technikalia</div>
    <h2>Co jest pod maską.</h2>
    <table class="table tech">
      <tr><td>Silnik</td><td>three.js 0.188 · Vite 8.4.6 · WebGL 2</td></tr>
      <tr><td>Render</td><td>ANGLE Metal · Apple M5 · 1920×1080</td></tr>
      <tr><td>Klatka</td><td>~260 draw calls · 1,09 mln trójkątów · 58 programów (z postprocessingiem)</td></tr>
      <tr><td>Świat</td><td>29 domów · 992 drzewa · 1 141,7 m drogi · 8 celów</td></tr>
      <tr><td>Zasoby</td><td>158 geometrii · 43 tekstury · model auta 1,54 MB</td></tr>
      <tr><td>Wydajność</td><td>59,3 fps @ 1920×1080; tryb Płynna / Ostra w pauzie</td></tr>
      <tr><td>Budowa</td><td>Vite 1,1 s; budowa świata w przeglądarce 2,3–2,9 s</td></tr>
      <tr><td>Plik</td><td>3,61 MB single HTML · offline · bez instalacji</td></tr>
      <tr><td>Kontrola</td><td>0 błędów w konsoli · PL/EN · WebGL2</td></tr>
    </table>
    <div class="two" style="margin-top:6mm">
      <div class="col">
        <div class="kicker" style="margin-bottom:2mm">Ograniczenia</div>
        <ul class="body" style="margin:0;padding-left:4mm">
          <li>Minimapa ma 212 px — na ekranie 4K może być za mała.</li>
          <li>Ślady mają 0,38 m szerokości; to więcej niż opona.</li>
          <li>Z ponad 30 m sama strzałka jest mała; prowadzą HUD i minimapa.</li>
          <li>Tylko klawiatura — brak dotyku i gamepada.</li>
          <li>Brak zapisu stanu i brak muzyki; dźwięk jest proceduralny.</li>
          <li>Na starszych GPU wybierz tryb „Płynna”.</li>
        </ul>
      </div>
      <div class="col">
        <div class="kicker" style="margin-bottom:2mm">Co dalej</div>
        <ul class="body" style="margin:0;padding-left:4mm">
          <li>Większa minimapa i wyraźniejsze numery.</li>
          <li>Węższe ślady i delikatniejsze krycie.</li>
          <li>Sterowanie dotykowe i gamepad.</li>
          <li>Zapis postępu i kilka tras.</li>
        </ul>
      </div>
    </div>
    <div class="pipeline">
      <div class="pipeline-k">Jak to jest zrobione</div>
      <div class="pipe">
        <div><b>01</b><strong>Świat</strong><span>Teren, droga, 29 domów i las powstają proceduralnie w kodzie.</span></div>
        <div><b>02</b><strong>Auto</strong><span>Jedyny model GLB: Fiat 125p Kombi, 1,54 MB, z paczkami na dachu.</span></div>
        <div><b>03</b><strong>Efekty</strong><span>Śnieg, światła, ślady i proporczyki: shadery, cząsteczki, vertex colours.</span></div>
        <div><b>04</b><strong>Interfejs</strong><span>HUD i minimapa: DOM + canvas, dwa języki, spójny styl.</span></div>
      </div>
    </div>
    <p class="note">Status 1.0 oznacza pełną pętlę i dopracowany wygląd — nie gotowość komercyjną. Powyższa lista jest krótka i celowo konkretna.</p>
  </div>
  ${foot(6)}
</section>

<!-- 07 RUN -->
<section class="page">
  ${head(7)}
  <div class="pad">
    <div class="kicker">06 · Uruchomienie</div>
    <h2>Otwórz plik.<br>Wciśnij spację.</h2>
    <div class="run-box">
      <div class="k">Jak zagrać</div>
      <ol>
        <li>Otwórz <code>Nocna-Poczta.html</code> w Chrome, Edge lub Firefox.</li>
        <li>Naciśnij <code>SPACJĘ</code>.</li>
        <li>Jedź. Pełny ekran: <code>F11</code> (Windows) lub <code>Ctrl+Cmd+F</code> (macOS).</li>
      </ol>
    </div>
    <div class="two">
      <div class="col">
        <div class="kicker" style="margin-bottom:2mm">Sterowanie</div>
        <table class="controls">
          <tr><td>W / S</td><td>gaz / hamulec</td></tr>
          <tr><td>A / D</td><td>skręt w lewo / w prawo</td></tr>
          <tr><td>Strzałki</td><td>to samo co WASD</td></tr>
          <tr><td><kbd>SPACJA</kbd></td><td>hamulec ręczny</td></tr>
          <tr><td><kbd>C</kbd></td><td>kamera</td></tr>
          <tr><td><kbd>M</kbd></td><td>dźwięk</td></tr>
          <tr><td><kbd>ESC</kbd></td><td>pauza, jakość, głośność</td></tr>
          <tr><td>PL / EN</td><td>język w HUD i pauzie</td></tr>
        </table>
      </div>
      <div class="col">
        <div class="kicker" style="margin-bottom:2mm">Wymagania</div>
        <p class="body">Przeglądarka z WebGL 2 i klawiatura. Gra działa offline, bez instalacji i bez serwera. Najlepiej w pełnym ekranie; na słabszym GPU wybierz „Płynna” w pauzie.</p>
        <p class="small">Dźwięk: proceduralny silnik, wiatr i dzwonek. Muzyki nie ma.</p>
      </div>
    </div>
    <div class="english">
      <div class="k">English summary</div>
      <p>Night Mail is a short stylised 3D driving game set in a snowy mountain village at night. Drive a small Fiat, stop at green arrows, deliver eight parcels and watch the windows light up. It runs offline in any WebGL2 browser, in Polish and English. Build 1.0, 26 December 2026. Known limitations: the minimap is small, skid marks are wide, there are no touch or gamepad controls, no save state and no music.</p>
    </div>
    <div class="closing">
      <div class="k">Na koniec</div>
      <p>„Wioska śpi. Zostań jeszcze chwilę.”</p>
    </div>
    <div style="margin-top:7mm;display:flex;justify-content:space-between;align-items:flex-end">
      <div>
        <div class="kicker" style="margin-bottom:1.5mm">Nocna Poczta</div>
        <div style="font:600 16pt 'Cormorant Garamond',Georgia,serif;color:#122033">Dread Thorn Studio · 2026</div>
      </div>
      <div class="small" style="text-align:right">Raport statusu · 26.12.2026<br>Wersja 1.0 · build produkcyjny</div>
    </div>
  </div>
  ${foot(7)}
</section>

</body></html>`;

const htmlPath = path.join(outDir, 'raport.html');
fs.writeFileSync(htmlPath, html);
console.log('html', htmlPath, (fs.statSync(htmlPath).size / 1048576).toFixed(2), 'MB');

const pdfPath = path.join(outDir, 'RAPORT-STATUSU-Nocna-Poczta.pdf');
const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--no-sandbox', '--font-render-hinting=none'],
});
const page = await browser.newPage();
await page.goto('file://' + htmlPath, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await new Promise((r) => setTimeout(r, 400));
await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
await browser.close();
console.log('pdf', pdfPath, (fs.statSync(pdfPath).size / 1048576).toFixed(2), 'MB');
