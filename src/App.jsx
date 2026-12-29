import React, { useState, useEffect, useRef } from 'react';

const supabaseUrl = 'https://wchkrciwunenomanythw.supabase.co/';
const supabaseKey = 'sb_publishable_8R-CSNXFGaZ_H1F4zSganA_EEWRbpHZ';

export default function App() {
  const [isbn, setIsbn] = useState('9789750719387');
  const [sayfaNo, setSayfaNo] = useState(42);
  const [aktifSekme, setAktifSekme] = useState('akis'); // 'akis' veya 'ekle'
  const [barkodDuzenle, setBarkodDuzenle] = useState(false);
  const [kullaniciAdi, setKullaniciAdi] = useState('');
  const [alintiMetni, setAlintiMetni] = useState('');
  const [kenarNotu, setKenarNotu] = useState('');
  const [notlar, setNotlar] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [kitap, setKitap] = useState(null);
  const [kameraAcik, setKameraAcik] = useState(false);
  const [hamGorsel, setHamGorsel] = useState(null);
  const [kirpmaY, setKirpmaY] = useState(30);
  const [kirpmaYukseklik, setKirpmaYukseklik] = useState(25);
  const [gorselKesit, setGorselKesit] = useState('');
  const [ocrYukleniyor, setOcrYukleniyor] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const temizUrl = supabaseUrl.trim().replace(/\/$/, '');
  const temizKey = supabaseKey.trim();
  const headersOlustur = () => {
    const h = { apikey: temizKey, 'Content-Type': 'application/json' };
    if (temizKey.startsWith('eyJ')) h['Authorization'] = `Bearer ${temizKey}`;
    return h;
  };

  useEffect(() => {
    const saf = isbn.replace(/[^0-9X]/gi, '');
    if (saf.length < 10) return setKitap(null);
    fetch(`https://googleapis.com{saf}`)
      .then((r) => r.json())
      .then((d) => {
        const info = d.items?.[0]?.volumeInfo;
        setKitap(info ? { baslik: info.title, yazar: info.authors?.join(', ') || 'Yazar Bilinmiyor', kapak: info.imageLinks?.thumbnail?.replace('http:', 'https:') } : { baslik: 'Kayıtlı Baskı', yazar: `ISBN: ${saf}`, kapak: null });
      }).catch(() => setKitap(null));
  }, [isbn]);

  const notlariGetir = async () => {
    if (!isbn || !sayfaNo || temizUrl.includes('BURAYA_')) return;
    setYukleniyor(true);
    try {
      const res = await fetch(`${temizUrl}/rest/v1/sayfa_notlari?isbn=eq.${isbn.trim()}&sayfa_no=eq.${Number(sayfaNo)}&order=created_at.desc`, { headers: headersOlustur() });
      if (res.ok) setNotlar(await res.json());
    } catch (e) {}
    setYukleniyor(false);
  };

  useEffect(() => { notlariGetir(); }, [isbn, sayfaNo]);

  const kamerayiAcKapat = async () => {
    if (kameraAcik) { streamRef.current?.getTracks().forEach((t) => t.stop()); return setKameraAcik(false); }
    if (!('BarcodeDetector' in window)) return alert('Tarayıcınız barkod okumayı desteklemiyor, kodu elle girebilirsiniz.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream; setKameraAcik(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
        const detector = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8'] });
        const timer = setInterval(async () => {
          if (!videoRef.current || !streamRef.current) return clearInterval(timer);
          const codes = await detector.detect(videoRef.current).catch(() => []);
          if (codes.length > 0) { setIsbn(codes[0].rawValue); clearInterval(timer); streamRef.current?.getTracks().forEach((t) => t.stop()); setKameraAcik(false); setBarkodDuzenle(false); }
        }, 500);
      }, 300);
    } catch (e) { alert('Kamera izni verilmedi.'); }
  };

  const fotografSecildi = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setHamGorsel(reader.result);
    reader.readAsDataURL(file);
  };

  const seridiKirp = () => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const sy = (kirpmaY / 100) * img.height;
      const sh = (kirpmaYukseklik / 100) * img.height;
      const w = Math.min(700, img.width);
      canvas.width = w; canvas.height = sh * (w / img.width);
      canvas.getContext('2d').drawImage(img, 0, sy, img.width, sh, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.75));
    };
    img.src = hamGorsel;
  });

  const gorselOlarakEkle = async () => { setGorselKesit(await seridiKirp()); setHamGorsel(null); };

  const yaziyaCevirOCR = async () => {
    setOcrYukleniyor(true);
    try {
      const kesit = await seridiKirp();
      if (!window.Tesseract) {
        await new Promise((res, rej) => {
          const sc = document.createElement('script');
          sc.src = 'https://jsdelivr.net';
          sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
        });
      }
      const { data: { text } } = await window.Tesseract.recognize(kesit, 'tur+eng');
      setAlintiMetni(text.replace(/\s+/g, ' ').trim()); setHamGorsel(null);
    } catch (e) { alert('Metin okunamadı, görsel olarak ekleyebilirsiniz.'); }
    setOcrYukleniyor(false);
  };

  const notEkle = async (e) => {
    e.preventDefault();
    if (!kenarNotu.trim() || !kullaniciAdi.trim()) return alert('Lütfen adınızı ve notunuzu yazın.');
    const res = await fetch(`${temizUrl}/rest/v1/sayfa_notlari`, {
      method: 'POST',
      headers: { ...headersOlustur(), Prefer: 'return=minimal' },
      body: JSON.stringify({ isbn: isbn.trim(), sayfa_no: Number(sayfaNo), kullanici_adi: kullaniciAdi.trim(), alinti_metni: alintiMetni.trim(), kenar_notu: kenarNotu.trim(), gorsel_kesit: gorselKesit || null })
    });
    if (res.ok) { setAlintiMetni(''); setKenarNotu(''); setGorselKesit(''); setAktifSekme('akis'); notlariGetir(); }
    else alert(`Hata: ${res.status}`);
  };
  const s = {
    wrap: { maxWidth: 480, margin: '0 auto', minHeight: '100vh', background: '#F4EFE6', fontFamily: 'system-ui, sans-serif', color: '#231F1D', paddingBottom: 40 },
    hero: { background: '#231F1D', color: '#FAF6EE', padding: '20px 18px 24px 18px', borderBottomLeftRadius: 24, borderBottomRightRadius: 24, boxShadow: '0 6px 20px rgba(35,31,29,0.18)' },
    body: { padding: '16px 16px 0 16px' },
    card: { background: '#FFFDF9', padding: 16, borderRadius: 16, boxShadow: '0 3px 12px rgba(35,31,29,0.05)', marginBottom: 14, border: '1px solid #E6DEC8' },
    input: { width: '100%', padding: 11, borderRadius: 10, border: '1px solid #DCD3C1', marginBottom: 10, boxSizing: 'border-box', fontSize: 14, background: '#FAF7F0' },
    btn: { padding: '10px 14px', borderRadius: 10, border: 'none', background: '#231F1D', color: '#FFFDF9', fontWeight: 600, cursor: 'pointer', fontSize: 13 }
  };

  return (
    <div style={s.wrap}>
      <div style={s.hero}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: '#E0B422', color: '#231F1D', display: 'grid', placeItems: 'center', fontWeight: 'bold', fontFamily: 'Georgia, serif', fontSize: 18 }}>S</div>
            <div>
              <div style={{ fontFamily: 'Georgia, serif', fontSize: 18, letterSpacing: 0.5 }}>Sayfa Kenarı</div>
              <div style={{ fontSize: 10, color: '#B5AA99', letterSpacing: 1.5, textTransform: 'uppercase' }}>Okur Buluşma Noktası</div>
            </div>
          </div>
          <button type="button" onClick={() => setBarkodDuzenle(!barkodDuzenle)} style={{ background: 'rgba(255,255,255,0.12)', color: '#FAF6EE', border: '1px solid rgba(255,255,255,0.2)', padding: '6px 12px', borderRadius: 20, fontSize: 12, cursor: 'pointer' }}>
            {barkodDuzenle ? '✕ Kapat' : '📖 Kitap Değiştir'}
          </button>
        </div>

        {kitap && (
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', background: 'rgba(255,255,255,0.06)', padding: 12, borderRadius: 14 }}>
            {kitap.kapak ? <img src={kitap.kapak} alt="" style={{ width: 44, height: 64, objectFit: 'cover', borderRadius: 6 }} /> : <div style={{ width: 44, height: 64, background: '#3A3430', borderRadius: 6, display: 'grid', placeItems: 'center' }}>📘</div>}
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'Georgia, serif', fontSize: 15, fontWeight: 'bold', color: '#FFFDF9' }}>{kitap.baslik}</div>
              <div style={{ fontSize: 12, color: '#C7BDB0', marginTop: 2 }}>{kitap.yazar}</div>
              <div style={{ fontSize: 10, color: '#E0B422', marginTop: 4 }}>ISBN: {isbn}</div>
            </div>
          </div>
        )}

        {barkodDuzenle && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={isbn} onChange={(e) => setIsbn(e.target.value)} placeholder="ISBN Barkod No..." style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', fontSize: 14, background: '#FFFDF9', color: '#231F1D' }} />
              <button type="button" onClick={kamerayiAcKapat} style={{ ...s.btn, background: kameraAcik ? '#C84B31' : '#E0B422', color: '#231F1D' }}>{kameraAcik ? 'Durdur' : '📷 Okut'}</button>
            </div>
            {kameraAcik && <video ref={videoRef} autoPlay playsInline style={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 10, marginTop: 10 }} />}
          </div>
        )}
      </div>

      <div style={s.body}>
        <div style={{ ...s.card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: '#FAF6EE' }}>
          <button type="button" onClick={() => setSayfaNo((p) => Math.max(1, Number(p) - 1))} style={{ ...s.btn, background: '#FFFDF9', color: '#231F1D', border: '1px solid #DCD3C1' }}>← Önceki</button>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Sayfa <input type="number" value={sayfaNo} onChange={(e) => setSayfaNo(Math.max(1, Number(e.target.value)))} style={{ width: 58, textAlign: 'center', padding: 6, borderRadius: 8, border: '1px solid #DCD3C1', fontWeight: 'bold', fontFamily: 'Georgia, serif', fontSize: 16 }} /></div>
          <button type="button" onClick={() => setSayfaNo((p) => Number(p) + 1)} style={{ ...s.btn, background: '#FFFDF9', color: '#231F1D', border: '1px solid #DCD3C1' }}>Sonraki →</button>
        </div>

        <div style={{ display: 'flex', gap: 8, background: '#E6DEC8', padding: 4, borderRadius: 14, marginBottom: 16 }}>
          <button type="button" onClick={() => setAktifSekme('akis')} style={{ flex: 1, padding: '10px', borderRadius: 11, border: 'none', fontWeight: 600, fontSize: 13, cursor: 'pointer', background: aktifSekme === 'akis' ? '#FFFDF9' : 'transparent', color: '#231F1D' }}>
            💬 Sayfadaki Notlar ({notlar.length})
          </button>
          <button type="button" onClick={() => setAktifSekme('ekle')} style={{ flex: 1, padding: '10px', borderRadius: 11, border: 'none', fontWeight: 600, fontSize: 13, cursor: 'pointer', background: aktifSekme === 'ekle' ? '#231F1D' : 'transparent', color: aktifSekme === 'ekle' ? '#FFFDF9' : '#5C5349' }}>
            ✍️ İz Bırak / Ekle
          </button>
        </div>
        {aktifSekme === 'akis' && (
          <div>
            {yukleniyor ? <p style={{ textAlign: 'center', color: '#8C7A6B', padding: 20 }}>Sayfa yükleniyor...</p> : notlar.length === 0 ? (
              <div style={{ ...s.card, textAlign: 'center', padding: '32px 16px', color: '#8C7A6B', borderStyle: 'dashed' }}>
                <div style={{ fontSize: 28, marginBottom: 8 }}>🕯️</div>
                Bu sayfaya henüz kimse dokunmamış.<br />
                <button type="button" onClick={() => setAktifSekme('ekle')} style={{ ...s.btn, marginTop: 14, background: '#E0B422', color: '#231F1D' }}>İlk Notu Sen Bırak</button>
              </div>
            ) : notlar.map((n) => (
              <div key={n.id} style={s.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#8C7A6B', marginBottom: 10 }}>
                  <strong style={{ color: '#231F1D' }}>@{n.kullanici_adi}</strong>
                  <span>{new Date(n.created_at).toLocaleDateString('tr-TR')}</span>
                </div>
                {n.gorsel_kesit && <img src={n.gorsel_kesit} alt="Alıntı" style={{ width: '100%', borderRadius: 10, marginBottom: 10, border: '1px solid #EAE3D2' }} />}
                {n.alinti_metni && <blockquote style={{ margin: '0 0 10px 0', padding: '10px 12px', background: '#FFF6D6', borderLeft: '3px solid #E0B422', borderRadius: 6, fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: 14 }}>“{n.alinti_metni}”</blockquote>}
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{n.kenar_notu}</p>
              </div>
            ))}
          </div>
        )}

        {aktifSekme === 'ekle' && (
          <form onSubmit={notEkle} style={s.card}>
            <h3 style={{ fontSize: 16, fontFamily: 'Georgia, serif', margin: '0 0 12px 0' }}>{sayfaNo}. Sayfaya Kendi Notunu Ekle</h3>
            <input placeholder="Adınız veya rumuzunuz" value={kullaniciAdi} onChange={(e) => setKullaniciAdi(e.target.value)} style={s.input} />
            <label style={{ display: 'block', textAlign: 'center', padding: 11, borderRadius: 10, border: '1px dashed #8C7A6B', background: '#FAF7F0', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginBottom: 10 }}>
              📷 Basılı Kitaptan Alıntı Çek / Yükle
              <input type="file" accept="image/*" capture="environment" onChange={fotografSecildi} style={{ display: 'none' }} />
            </label>
            {hamGorsel && (
              <div style={{ padding: 12, background: '#F4EFE6', borderRadius: 12, marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>✂️ Altını çizdiğiniz satırları çerçeveleyin:</div>
                <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 8, marginBottom: 8 }}>
                  <img src={hamGorsel} alt="" style={{ width: '100%', display: 'block', opacity: 0.45 }} />
                  <div style={{ position: 'absolute', left: 0, right: 0, top: `${kirpmaY}%`, height: `${kirpmaYukseklik}%`, borderTop: '2px solid #E0B422', borderBottom: '2px solid #E0B422', background: 'rgba(255,246,214,0.35)', boxShadow: '0 0 0 999px rgba(0,0,0,0.35)' }} />
                </div>
                <div style={{ fontSize: 11 }}>Konum: <input type="range" min="0" max={100 - kirpmaYukseklik} value={kirpmaY} onChange={(e) => setKirpmaY(Number(e.target.value))} style={{ width: '100%' }} /></div>
                <div style={{ fontSize: 11, marginBottom: 8 }}>Kalınlık: <input type="range" min="10" max="45" value={kirpmaYukseklik} onChange={(e) => setKirpmaYukseklik(Number(e.target.value))} style={{ width: '100%' }} /></div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={gorselOlarakEkle} style={{ ...s.btn, flex: 1 }}>🖼️ Görsel Ekle</button>
                  <button type="button" onClick={yaziyaCevirOCR} disabled={ocrYukleniyor} style={{ ...s.btn, flex: 1, background: '#2B59C3' }}>{ocrYukleniyor ? 'Okunuyor...' : '📝 Yazıya Çevir'}</button>
                </div>
              </div>
            )}
            {gorselKesit && (
              <div style={{ position: 'relative', marginBottom: 10 }}>
                <img src={gorselKesit} alt="" style={{ width: '100%', borderRadius: 8, border: '1px solid #E0B422' }} />
                <button type="button" onClick={() => setGorselKesit('')} style={{ position: 'absolute', top: 6, right: 6, background: '#C84B31', color: '#fff', border: 'none', borderRadius: 6, padding: '2px 8px', fontSize: 11, cursor: 'pointer' }}>Kaldır</button>
              </div>
            )}
            <textarea placeholder="Altını çizdiğiniz cümle..." value={alintiMetni} onChange={(e) => setAlintiMetni(e.target.value)} maxLength={350} rows={2} style={{ ...s.input, fontFamily: 'Georgia, serif', fontStyle: 'italic', background: '#FFFDF2' }} />
            <textarea placeholder="Sayfa kenarına notunuz..." value={kenarNotu} onChange={(e) => setKenarNotu(e.target.value)} rows={3} style={s.input} />
            <button type="submit" style={{ ...s.btn, width: '100%', padding: 13, background: '#E0B422', color: '#231F1D', fontSize: 14 }}>Sayfaya Kaydet</button>
          </form>
        )}
      </div>
    </div>
  );
}
