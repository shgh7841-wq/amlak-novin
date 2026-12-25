
const SUPABASE_URL =
  'https://dbldjdzwugpmrylompps.supabase.co';

const SUPABASE_KEY =
  'sb_publishable_mdE7bnq_-Gq-Cds4LLNSuQ_K_zm1ylF';

// ایمیل فقط برای احراز هویت داخلی استفاده می‌شود.
const ADMIN_EMAIL = 'javadghafouri8432@gmail.com';

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let currentImages = [];
let markedForRemoval = new Set();

const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

function showLogin() {
  $('loginView').hidden = false;
  $('adminApp').hidden = true;
}

function showAdmin() {
  $('loginView').hidden = true;
  $('adminApp').hidden = false;
}

async function verifyAdmin() {
  const {
    data: { session },
    error: sessionError
  } = await db.auth.getSession();

  if (sessionError || !session) {
    showLogin();
    return false;
  }

  const { data, error } = await db
    .from('admin_users')
    .select('user_id')
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (error || !data) {
    await db.auth.signOut();
    showLogin();
    $('loginMessage').textContent =
      'این حساب اجازه ورود به پنل مدیریت را ندارد.';
    return false;
  }

  showAdmin();
  await loadProperties();

  return true;
}

// ورود مدیر
$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();

  $('loginMessage').textContent = 'در حال بررسی اطلاعات...';

  const username = $('username').value.trim().toUpperCase();
  const password = $('password').value;

  if (username !== 'ADMIN') {
    $('loginMessage').textContent =
      'نام کاربری صحیح نیست.';
    return;
  }

  const { error } = await db.auth.signInWithPassword({
    email: ADMIN_EMAIL,
    password
  });

  if (error) {
    $('loginMessage').textContent =
      'نام کاربری یا رمز عبور اشتباه است.';
    return;
  }

  $('password').value = '';

  const valid = await verifyAdmin();

  if (valid) {
    $('loginMessage').textContent = '';
  }
});

// خروج
$('logoutButton').addEventListener('click', async () => {
  await db.auth.signOut();
  showLogin();
  $('password').value = '';
});

// تبدیل مبلغ به عدد قابل ذخیره
function parseAmount(value) {
  let number = String(value ?? '').trim();

  // تبدیل اعداد فارسی به انگلیسی
  number = number.replace(/[۰-۹]/g, digit =>
    String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
  );

  // تبدیل اعداد عربی به انگلیسی
  number = number.replace(/[٠-٩]/g, digit =>
    String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
  );

  // حذف جداکننده‌های هزارگان و فاصله‌ها
  number = number.replace(/[,\u060C\u066C\s]/g, '');

  if (number === '') return 0;

  if (!/^\d+$/.test(number)) {
    throw new Error('لطفاً مبلغ را فقط با عدد وارد کنید.');
  }

  const result = Number(number);

  if (!Number.isSafeInteger(result)) {
    throw new Error('مبلغ واردشده بیش از حد مجاز است.');
  }

  return result;
}

// نمایش مبلغ
function money(value) {
  return Number(value || 0).toLocaleString('fa-IR');
}

// نمایش آگهی‌ها
async function loadProperties() {
  $('propertyList').textContent = 'در حال دریافت آگهی‌ها...';

  const { data: properties, error } = await db
    .from('properties')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    $('propertyList').textContent =
      'خطا در دریافت آگهی‌ها: ' + error.message;
    return;
  }

  if (!properties || properties.length === 0) {
    $('propertyList').textContent =
      'هنوز ملکی ثبت نشده است.';
    return;
  }

  $('propertyList').innerHTML = properties.map(p => {
    const statusNames = {
      draft: 'پیش‌نویس',
      published: 'منتشرشده',
      sold: 'فروخته‌شده',
      rented: 'اجاره‌رفته',
      inactive: 'غیرفعال'
    };

    return `
      <article class="property-card">
        <h3>${escapeHTML(p.title)}</h3>

        <p>
          نوع ملک: ${escapeHTML(p.property_type)}
          |
          معامله: ${escapeHTML(p.deal_type)}
        </p>

        <p>
          شهر: ${escapeHTML(p.city)}
          |
          متراژ: ${escapeHTML(p.area ?? '-')}
        </p>

        <p>
          قیمت: ${money(p.price)} تومان
        </p>

        <p>
          وضعیت: ${statusNames[p.status] || escapeHTML(p.status)}
        </p>

        <div class="property-actions">
          <button data-action="edit" data-id="${p.id}">
            ویرایش
          </button>

          <button class="publish"
            data-action="toggle" data-id="${p.id}"
            data-status="${p.status}">
            ${p.status === 'published' ? 'غیرفعال‌کردن' : 'انتشار آگهی'}
          </button>

          <button class="delete"
            data-action="delete" data-id="${p.id}">
            حذف
          </button>
        </div>
      </article>
    `;
  }).join('');
}

// استخراج مسیر فایل از لینک تصویر
function storagePathFromUrl(url) {
  const marker = '/object/public/property-images/';
  const index = String(url).indexOf(marker);

  if (index === -1) return null;

  return decodeURIComponent(
    url.substring(index + marker.length)
  );
}

// حذف فایل از Storage
async function removeStorageFiles(urls) {
  const paths = urls
    .map(storagePathFromUrl)
    .filter(Boolean);

  if (!paths.length) return;

  const { error } = await db.storage
    .from('property-images')
    .remove(paths);

  if (error) {
    throw error;
  }
}

// نمایش تصاویر فعلی ملک
function renderExistingImages() {
  $('existingImages').innerHTML = currentImages.map(img => `
    <div class="image-item ${
      markedForRemoval.has(img.id) ? 'marked' : ''
    }">
      <img src="${escapeHTML(img.image_url)}" alt="تصویر ملک">

      <button type="button"
        data-action="remove-image"
        data-id="${img.id}">
        ${
          markedForRemoval.has(img.id)
            ? 'لغو حذف تصویر'
            : 'حذف تصویر'
        }
      </button>
    </div>
  `).join('');
}

// بارگذاری اطلاعات برای ویرایش
async function editProperty(id) {
  const { data: p, error } = await db
    .from('properties')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    alert('خطا در دریافت اطلاعات ملک');
    return;
  }

  $('propertyId').value = p.id;
  $('title').value = p.title || '';
  $('propertyType').value = p.property_type || '';
  $('dealType').value = p.deal_type || '';
  $('province').value = p.province || '';
  $('city').value = p.city || '';
  $('address').value = p.address || '';
  $('area').value = p.area ?? '';
  $('bedrooms').value = p.bedrooms ?? '';

  $('price').value = p.price ?? 0;
  $('deposit').value = p.deposit ?? 0;
  $('monthlyRent').value = p.monthly_rent ?? 0;

  $('description').value = p.description || '';
  $('status').value = p.status || 'draft';

  const { data: images, error: imageError } = await db
    .from('property_images')
    .select('*')
    .eq('property_id', id)
    .order('sort_order');

  if (imageError) {
    alert('خطا در دریافت تصاویر ملک');
    return;
  }

  currentImages = images || [];
  markedForRemoval = new Set();

  renderExistingImages();

  $('formTitle').textContent = 'ویرایش ملک';
  $('saveButton').textContent = 'ذخیره تغییرات';
  $('cancelEdit').hidden = false;

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// بازنشانی فرم
function resetForm() {
  $('propertyForm').reset();

  $('propertyId').value = '';
  $('province').value = 'قزوین';
  $('city').value = 'کوهین';
  $('price').value = 0;
  $('deposit').value = 0;
  $('monthlyRent').value = 0;
  $('status').value = 'draft';

  $('images').value = '';
  $('formTitle').textContent = 'ثبت ملک جدید';
  $('saveButton').textContent = 'ثبت ملک';
  $('cancelEdit').hidden = true;
  $('existingImages').innerHTML = '';

  currentImages = [];
  markedForRemoval = new Set();

  $('formMessage').textContent = '';
}

$('cancelEdit').addEventListener('click', resetForm);

// ذخیره اطلاعات ملک
$('propertyForm').addEventListener('submit', async event => {
  event.preventDefault();

  $('saveButton').disabled = true;
  $('formMessage').textContent = 'در حال ذخیره اطلاعات...';

  try {
    const id = $('propertyId').value;

    const optionalNumber = value =>
      value.trim() === '' ? null : Number(value);

    const payload = {
      title: $('title').value.trim(),
      property_type: $('propertyType').value,
      deal_type: $('dealType').value,
      province: $('province').value.trim() || 'قزوین',
      city: $('city').value.trim() || 'کوهین',
      address: $('address').value.trim() || null,
      area: optionalNumber($('area').value),
      bedrooms: optionalNumber($('bedrooms').value),

      // تبدیل مبلغ‌های تایپ‌شده به عدد
      price: parseAmount($('price').value),
      deposit: parseAmount($('deposit').value),
      monthly_rent: parseAmount($('monthlyRent').value),

      description: $('description').value.trim() || null,
      status: $('status').value,
      updated_at: new Date().toISOString()
    };

    if (!payload.title || !payload.property_type || !payload.deal_type) {
      throw new Error('عنوان، نوع ملک و نوع معامله الزامی هستند.');
    }

    let propertyId = id;

    if (id) {
      const { error } = await db
        .from('properties')
        .update(payload)
        .eq('id', id);

      if (error) throw error;

    } else {
      const { data, error } = await db
        .from('properties')
        .insert(payload)
        .select('id')
        .single();

      if (error) throw error;

      propertyId = data.id;
    }

    // حذف تصاویر علامت‌گذاری‌شده
    const deletedImages = currentImages.filter(img =>
      markedForRemoval.has(img.id)
    );

    if (deletedImages.length) {
      const { error } = await db
        .from('property_images')
        .delete()
        .in('id', deletedImages.map(img => img.id));

      if (error) throw error;

      await removeStorageFiles(
        deletedImages.map(img => img.image_url)
      );
    }

    // بارگذاری تصاویر جدید
    const files = Array.from($('images').files);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      if (!file.type.startsWith('image/')) {
        throw new Error('فقط فایل تصویری قابل بارگذاری است.');
      }

      if (file.size > 8 * 1024 * 1024) {
        throw new Error('حجم هر تصویر باید کمتر از ۸ مگابایت باشد.');
      }

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

      const path =
        propertyId + '/' + Date.now() + '-' + i + '-' + safeName;

      const { error: uploadError } = await db.storage
        .from('property-images')
        .upload(path, file, {
          cacheControl: '3600',
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = db.storage
        .from('property-images')
        .getPublicUrl(path);

      const { error: insertImageError } = await db
        .from('property_images')
        .insert({
          property_id: propertyId,
          image_url: publicData.publicUrl,
          sort_order: currentImages.length + i
        });

      if (insertImageError) {
        await db.storage
          .from('property-images')
          .remove([path]);

        throw insertImageError;
      }
    }

    $('formMessage').textContent =
      'اطلاعات ملک با موفقیت ذخیره شد.';

    resetForm();
    await loadProperties();

  } catch (error) {
    $('formMessage').textContent =
      'خطا: ' + error.message;

  } finally {
    $('saveButton').disabled = false;
  }
});

// مدیریت دکمه‌های آگهی‌ها
$('propertyList').addEventListener('click', async event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;

  const id = button.dataset.id;
  const action = button.dataset.action;

  if (action === 'edit') {
    await editProperty(id);
  }

  if (action === 'delete') {
    if (!confirm('آیا از حذف این ملک مطمئن هستید؟')) return;

    try {
      const { data: images, error: imageError } = await db
        .from('property_images')
        .select('image_url')
        .eq('property_id', id);

      if (imageError) throw imageError;

      await removeStorageFiles(
        (images || []).map(img => img.image_url)
      );

      const { error } = await db
        .from('properties')
        .delete()
        .eq('id', id);

      if (error) throw error;

      alert('ملک حذف شد.');
      await loadProperties();

    } catch (error) {
      alert('خطا در حذف: ' + error.message);
    }
  }

  if (action === 'toggle') {
    const oldStatus = button.dataset.status;
    const newStatus =
      oldStatus === 'published' ? 'inactive' : 'published';

    const { error } = await db
      .from('properties')
      .update({
        status: newStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) {
      alert('خطا در تغییر وضعیت: ' + error.message);
      return;
    }

    await loadProperties();
  }
});

// انتخاب حذف تصاویر
$('existingImages').addEventListener('click', event => {
  const button = event.target.closest(
    'button[data-action="remove-image"]'
  );

  if (!button) return;

  const id = button.dataset.id;

  if (markedForRemoval.has(id)) {
    markedForRemoval.delete(id);
  } else {
    markedForRemoval.add(id);
  }

  renderExistingImages();
});

// بررسی ورود قبلی مدیر
document.addEventListener('DOMContentLoaded', async () => {
  await verifyAdmin();
});
