
const SUPABASE_URL = 'https://dbldjdzwugpmrylompps.supabase.co';
const SUPABASE_KEY = 'sb_publishable_mdE7bnq_-Gq-Cds4LLNSuQ_K_zm1ylF';

let supabaseClient = null;
let allProperties = [];

const translations = {
  'باغ':'Garden',
  'ویلا':'Villa',
  'مسکونی':'Residential',
  'تجاری':'Commercial',
  'زمین':'Land',
  'آپارتمان':'Apartment',
  'خرید':'Buy',
  'فروش':'Sell',
  'رهن':'Deposit',
  'اجاره':'Rent',
  'توافقی':'Negotiable',
  'ملک':'Property'
};

function currentLang(){
  return localStorage.getItem('siteLanguage') || 'fa';
}

function applyLanguage(lang){
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';

  document.querySelectorAll('[data-fa][data-en]').forEach(el=>{
    el.textContent = lang === 'en' ? el.dataset.en : el.dataset.fa;
  });

  document.querySelectorAll('[data-fa-placeholder][data-en-placeholder]').forEach(el=>{
    el.placeholder = lang === 'en'
      ? el.dataset.enPlaceholder
      : el.dataset.faPlaceholder;
  });

  const btn = document.getElementById('languageButton');
  if(btn){
    btn.textContent = lang === 'en' ? 'English / فارسی' : 'فارسی / English';
  }

  localStorage.setItem('siteLanguage',lang);

  if(document.getElementById('propertyList')){
    renderProperties(allProperties);
  }
}

function toggleLanguage(){
  applyLanguage(currentLang() === 'fa' ? 'en' : 'fa');
}

function toggleTheme(){
  const newTheme =
    document.body.dataset.theme === 'light' ? 'dark' : 'light';

  document.body.dataset.theme = newTheme;
  document.body.classList.toggle('light', newTheme === 'light');

  localStorage.setItem('siteTheme', newTheme);
}

function translateValue(value){
  if(currentLang() === 'fa') return value || '';
  return translations[value] || value || '';
}

function safe(value){
  return String(value ?? '').replace(/[&<>"']/g,c=>({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[c]));
}

function money(value){
  if(value === null || value === undefined || value === ''){
    return currentLang() === 'en' ? 'Negotiable' : 'توافقی';
  }

  const n = Number(value);

  return Number.isFinite(n)
    ? n.toLocaleString(currentLang() === 'fa' ? 'fa-IR' : 'en-US')
    : safe(value);
}

async function initSupabase(){
  if(!window.supabase) return;

  supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );
}

// دریافت آگهی‌ها همراه تصاویر
async function fetchProperties(){
  await initSupabase();

  if(!supabaseClient) return [];

  const {data: properties,error} = await supabaseClient
    .from('properties')
    .select('*')
    .eq('status','published')
    .order('created_at',{ascending:false});

  if(error){
    console.error('Supabase properties:',error);
    return [];
  }

  const {data: images,error: imageError} = await supabaseClient
    .from('property_images')
    .select('property_id,image_url,sort_order')
    .order('sort_order');

  if(imageError){
    console.error('Supabase images:',imageError);
  }

  return (properties || []).map(property => ({
    ...property,
    images: (images || []).filter(
      img => img.property_id === property.id
    )
  }));
}

// نمایش آگهی‌ها و تصاویر
function renderProperties(items){
  const list = document.getElementById('propertyList');

  if(!list) return;

  if(!items.length){
    list.innerHTML = `<p class="notice">${
      currentLang() === 'en'
        ? 'No published listings found.'
        : 'هنوز آگهی منتشرشده‌ای ثبت نشده است.'
    }</p>`;
    return;
  }

  list.innerHTML = items.map(p=>{
    const deal = translateValue(p.deal_type || '');
    const kind = translateValue(p.property_type || 'ملک');
    const price = p.price || p.deposit || p.monthly_rent;

    const area = p.area
      ? `${safe(p.area)} ${currentLang() === 'en' ? 'm²' : 'متر'}`
      : '-';

    const image = p.images && p.images.length
      ? `
        <div style="
          display:grid;
          grid-template-columns:${p.images.length > 1 ? 'repeat(2,minmax(0,1fr))' : '1fr'};
          gap:5px;
          width:100%;
          overflow:hidden;
          border-radius:10px 10px 0 0;
        ">
          ${p.images.map(img => `
            <img
              class="property-image"
              src="${safe(img.image_url)}"
              alt="${safe(p.title || kind)}"
              loading="lazy"
              style="
                display:block;
                width:100%;
                max-width:100%;
                min-width:0;
                height:220px;
                object-fit:contain;
                background:#f1f1f1;
              "
            >
          `).join('')}
        </div>
      `
      : '';

    return `
      <article class="property"
        data-kind="${safe(p.property_type || '')}"
        data-deal="${safe(p.deal_type || '')}"
        data-city="${safe(p.city || '')}">

        ${image}

        <div class="property-content" style="padding:12px;">
          <span class="tag">${safe(deal)}</span>

          <h3>${safe(p.title || kind)}</h3>

          <p class="muted">📍 ${safe(p.city || '')}</p>

          <p class="muted">
            ${currentLang() === 'en' ? 'Area' : 'متراژ'}: ${area}
          </p>

          <div class="price">
            ${money(price)}
            ${currentLang() === 'en' ? 'Toman' : 'تومان'}
          </div>
        </div>

      </article>
    `;
  }).join('');
}

function filterListings(){
  const kind =
    document.getElementById('kindFilter')?.value ||
    new URLSearchParams(location.search).get('kind') ||
    '';

  const deal = document.getElementById('dealFilter')?.value || '';

  const city = (
    document.getElementById('cityFilter')?.value || ''
  ).trim().toLowerCase();

  const max =
    Number(document.getElementById('budgetFilter')?.value) || Infinity;

  const filtered = allProperties.filter(p=>{
    const price = Number(
      p.price || p.deposit || p.monthly_rent
    ) || 0;

    return (
      (!kind || p.property_type === kind) &&
      (!deal || p.deal_type === deal) &&
      (!city || String(p.city || '').toLowerCase().includes(city)) &&
      (!Number.isFinite(max) || price <= max)
    );
  });

  renderProperties(filtered);
}

document.addEventListener('DOMContentLoaded',async()=>{

  const savedTheme = localStorage.getItem('siteTheme') || 'dark';

  document.body.dataset.theme = savedTheme;
  document.body.classList.toggle('light', savedTheme === 'light');

  applyLanguage(currentLang());

  if(document.getElementById('propertyList')){
    const list = document.getElementById('propertyList');

    list.innerHTML = `<p class="notice">${
      currentLang() === 'en'
        ? 'Loading listings...'
        : 'در حال دریافت آگهی‌ها...'
    }</p>`;

    allProperties = await fetchProperties();

    const params = new URLSearchParams(location.search);
    const kind = params.get('kind');

    if(kind && document.getElementById('kindFilter')){
      document.getElementById('kindFilter').value = kind;
    }

    filterListings();
  }
});
