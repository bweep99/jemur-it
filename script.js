let map, currentMarker, weatherData;
let activeTab = 'today';

document.addEventListener('DOMContentLoaded', () => {
    map = L.map('map', { zoomControl: false }).setView([-6.2088, 106.8456], 11);
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);

    map.on('click', (e) => handleLocationSelect(e.latlng.lat, e.latlng.lng));
    document.getElementById('search-input').addEventListener('keypress', (e) => {
        if(e.key === 'Enter') executeSearch();
    });
});

function handleLocationSelect(lat, lng) {
    if (currentMarker) map.removeLayer(currentMarker);
    currentMarker = L.marker([lat, lng]).addTo(map);
    map.flyTo([lat, lng], 13);
    openModal(true);
    fetchWeatherData(lat, lng);
}

async function fetchWeatherData(lat, lng) {
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current_weather=true&hourly=temperature_2m,relativehumidity_2m,weathercode,windspeed_10m&forecast_days=2&timezone=auto`;
        const res = await fetch(url);
        if(!res.ok) throw new Error("API Failed");
        weatherData = await res.json();
        
        activeTab = 'today';
        updateTabsUI();
        renderPopup();
    } catch (err) {
        console.error(err);
        document.getElementById('status-title').innerText = "Gagal Memuat";
        document.getElementById('main-icon').className = "fa-solid fa-triangle-exclamation";
    }
}

function renderPopup() {
    const hourly = weatherData.hourly;
    const now = new Date();
    let currentHour = now.getHours();
    let isTomorrow = (activeTab === 'tomorrow');
    let displayIdx = isTomorrow ? 24 + 12 : currentHour;
    if (displayIdx >= hourly.time.length) displayIdx = hourly.time.length - 1;

    // Data
    const code = hourly.weathercode[displayIdx];
    const hum = hourly.relativehumidity_2m[displayIdx];
    const temp = hourly.temperature_2m[displayIdx];
    const wind = hourly.windspeed_10m[displayIdx];

    // 1. Tentukan Status & Estimasi
    const state = determineState(code, hum, temp, activeTab);
    const estimate = calculateDryingTime(temp, hum, wind, state.isRain, state.isFreeze);

    // --- UPDATE UI ---
    const modalContent = document.getElementById('modal-card');
    const header = document.getElementById('modal-header');

    // RESET WARNA LOADING (PENTING!)
    header.style.background = ""; 
    
    // Terapkan Class Tema Baru
    modalContent.className = `modal-content ${state.theme}`;

    // Teks Header
    document.getElementById('status-badge').innerText = isTomorrow ? "PREDIKSI BESOK" : "STATUS SAAT INI";
    document.getElementById('status-title').innerText = state.title;
    document.getElementById('status-desc').innerText = state.desc;
    document.getElementById('main-icon').className = `fa-solid ${state.icon}`;

    // Teks Estimasi & Angka
    document.getElementById('drying-estimate').innerText = estimate;
    document.getElementById('val-temp').innerText = `${temp}°`;
    document.getElementById('val-hum').innerText = `${hum}%`;
    document.getElementById('val-wind').innerText = `${wind}km`;

    renderForecastList(hourly, currentHour, isTomorrow);
}

// --- LOGIKA STATUS ---
function determineState(code, hum, temp, tab) {
    // 1. HUJAN (MERAH)
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 99)) {
        return {
            theme: 'theme-danger', icon: 'fa-cloud-showers-heavy',
            title: 'Jangan Jemur!', desc: tab === 'today' ? 'Sedang turun hujan.' : 'Besok diprediksi hujan.',
            isRain: true
        };
    }
    // 2. BEKU (MERAH)
    if ((code >= 71 && code <= 77) || temp <= 5) {
        return {
            theme: 'theme-danger', icon: 'fa-snowflake',
            title: 'Membeku!', desc: 'Suhu terlalu dingin.',
            isFreeze: true
        };
    }
    // 3. LEMBAB/DINGIN (KUNING)
    if (temp < 20 || code === 3 || hum > 80) {
        return {
            theme: 'theme-warn', icon: 'fa-cloud',
            title: 'Kurang Efektif', desc: 'Mendung atau lembab tinggi.'
        };
    }
    // 4. WAKTU EMAS (HIJAU)
    if (temp >= 28 && hum <= 60 && code <= 1) {
        return {
            theme: 'theme-super', icon: 'fa-shirt',
            title: 'Waktu Emas!', desc: 'Panas terik & kering.'
        };
    }
    // 5. AMAN (BIRU)
    return {
        theme: 'theme-aman', icon: 'fa-cloud-sun',
        title: 'Aman Jemur', desc: 'Cuaca cukup kondusif.'
    };
}

// --- LOGIKA WAKTU ---
function calculateDryingTime(temp, hum, wind, isRain, isFreeze) {
    if (isRain) return "Tidak akan kering (Hujan)";
    if (isFreeze) return "Membeku (Terlalu Dingin)";
    let score = (temp * 1.5) + (wind * 0.5) - (hum * 0.4);
    if (score > 30) return "± 1 - 2 Jam (Sangat Cepat)";
    if (score > 20) return "± 2 - 3 Jam (Cepat)";
    if (score > 10) return "± 3 - 5 Jam (Normal)";
    return "± 5 - 8 Jam (Lambat)";
}

function renderForecastList(hourly, currentHour, isTomorrow) {
    const list = document.getElementById('forecast-list');
    list.innerHTML = "";
    let start = isTomorrow ? 24 + 7 : currentHour + 1;

    for(let i=0; i<4; i++) {
        let idx = start + i;
        if(idx < hourly.time.length) {
            let t = hourly.time[idx].split('T')[1];
            let c = hourly.weathercode[idx];
            let asset = getWeatherAsset(c);
            list.innerHTML += `
            <div class="forecast-item">
                <span style="font-weight:600; width:50px">${t}</span>
                <span style="flex:1; text-align:center"><i class="fa-solid ${asset.icon}" style="color:${asset.color}"></i></span>
                <span style="width:100px; text-align:right; font-size:0.8rem; color:#666">${asset.label}</span>
            </div>`;
        }
    }
}

function getWeatherAsset(code) {
    if(code === 0) return {icon:'fa-sun', color:'#f39c12', label:'Cerah'};
    if(code >= 1 && code <= 3) return {icon:'fa-cloud-sun', color:'#2980b9', label:'Berawan'};
    if(code >= 51) return {icon:'fa-umbrella', color:'#3498db', label:'Hujan'};
    return {icon:'fa-cloud', color:'#95a5a6', label:'Mendung'};
}

// Utils
function openModal(loading) {
    const modal = document.getElementById('result-modal');
    if(loading) {
        // Reset Style (Loading Grey)
        document.getElementById('modal-card').className = "modal-content";
        document.getElementById('modal-header').style.background = "#95a5a6";
        document.getElementById('status-badge').innerText = "LOADING";
        document.getElementById('status-title').innerText = "Menganalisis...";
        document.getElementById('drying-estimate').innerText = "...";
        document.getElementById('main-icon').className = "fa-solid fa-circle-notch fa-spin";
    }
    modal.classList.add('active');
}
function closeModal() { document.getElementById('result-modal').classList.remove('active'); }
function switchTab(t) { activeTab = t; updateTabsUI(); renderPopup(); }
function updateTabsUI() {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-btn')[activeTab === 'today' ? 0 : 1].classList.add('active');
}
async function executeSearch() {
    const q = document.getElementById('search-input').value;
    const ul = document.getElementById('search-results');
    if(!q) return;
    ul.classList.remove('hidden'); ul.innerHTML = '<li style="text-align:center; color:#999">Mencari...</li>';
    try {
        const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=5&language=id&format=json`);
        const data = await res.json();
        ul.innerHTML = '';
        if(!data.results) { ul.innerHTML = '<li style="text-align:center">Tidak ditemukan</li>'; return; }
        data.results.forEach(p => {
            const li = document.createElement('li');
            li.innerHTML = `<i class="fa-solid fa-map-pin" style="color:#c0392b"></i> ${p.name}, <small>${p.admin1||''}</small>`;
            li.onclick = () => { ul.classList.add('hidden'); document.getElementById('search-input').value = p.name; handleLocationSelect(p.latitude, p.longitude); };
            ul.appendChild(li);
        });
    } catch(e) { console.error(e); }
}
function useMyLocation() {
    if(navigator.geolocation) {
        const btn = document.getElementById('btn-gps'); btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
        navigator.geolocation.getCurrentPosition(p => { btn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i>'; handleLocationSelect(p.coords.latitude, p.coords.longitude); }, 
        () => { alert("Gagal ambil lokasi"); btn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i>'; });
    }
}
function toggleNotif() {
    const chk = document.getElementById('notif-chk');
    if(chk.checked) { if("Notification" in window) { Notification.requestPermission().then(p => { if(p !== "granted") { alert("Izin ditolak"); chk.checked=false; } else { new Notification("Jemur.in", {body: "Notifikasi Hujan Aktif!"}); } }); } else { alert("Browser tidak support notifikasi"); chk.checked=false; } }
}