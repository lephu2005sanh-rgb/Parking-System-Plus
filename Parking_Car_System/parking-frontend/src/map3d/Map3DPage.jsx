import { useEffect, useMemo, useState } from 'react';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './ui/map3d.css';
import MapCanvas from './core/MapCanvas';
import { createMapStore } from './core/mapStore';
import { MapStoreContext, useMap, useMapApi } from './core/MapContext';
import { deviceFor } from './core/presets';
import { startLiveData } from './data/liveData';
import provinces from './data/provinces.json';
import city from './data/city-hcm.json';
import fptLot from './data/fpt-lot.json';
import { CityPills, CityScene } from './levels/CityLevel';
import { CountryPills, CountryScene } from './levels/CountryLevel';
import { LotPills, LotScene, LotZoneChips } from './levels/LotLevel';
import { MobileHeader, MobileInSection, MobileSheet } from './ui/MobileHud';
import WebHud from './ui/WebHud';

// Bản đồ 3 cấp Toàn quốc → TP.HCM → Bãi FPT HCM (FR-30), dựng bằng React Three Fiber theo mockup đã duyệt.
// Giai đoạn 3: nền vector + khối + nhãn + panel cho cấp Toàn quốc và TP.HCM, số liệu trực tiếp.
// Giai đoạn 4: cấp bãi FPT 3D – 134 ô trạng thái trực tiếp, đường dẫn từ Cổng 1, panel/thẻ/toast.

/** Thông tin mô hình 3D theo twinKey của API (số zone đếm từ mã ô A-01, B-12…). */
const TWIN_META = {
  'fpt-hcm': { kind: `Bãi mặt đất · ${new Set(fptLot.SLOTS.map((s) => String(s[3])[0])).size} zone · ô chéo` },
};

function Scene() {
  const level = useMap((s) => s.level);
  if (level === 'country') return <CountryScene />;
  if (level === 'map') return <CityScene />;
  return <LotScene />;
}

function Pills() {
  const level = useMap((s) => s.level);
  if (level === 'country') return <CountryPills />;
  if (level === 'map') return <CityPills />;
  return <LotPills />;
}

/** Mây trôi + dải chân trời của mockup (nằm dưới canvas trong suốt). */
function Backdrop({ mobile }) {
  const clouds = mobile
    ? [{ left: '4%', top: '6%', width: 200, height: 60 }, { left: '52%', top: '14%', width: 220, height: 64, animationDuration: '85s' }]
    : [
      { left: '6%', top: '9%', width: 340, height: 90 },
      { left: '58%', top: '5%', width: 420, height: 110, animationDuration: '90s' },
      { left: '30%', top: '22%', width: 260, height: 70, animationDuration: '55s' },
    ];
  return (
    <>
      {clouds.map((c, i) => <div key={i} aria-hidden="true" className="pk-cloud" style={c} />)}
      <div aria-hidden="true" className="pk-horizon" style={{ height: mobile ? '40%' : '34%' }} />
    </>
  );
}

/** Chữ "P" trên khối bãi vẽ bằng canvas: chờ font Plus Jakarta Sans 800 (tối đa 1,5 s) rồi mới dựng cảnh. */
function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const done = () => { if (alive) setReady(true); };
    const timer = setTimeout(done, 1500);
    (document.fonts?.load('800 28px "Plus Jakarta Sans"') ?? Promise.resolve()).then(done, done);
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return ready;
}

function Layout() {
  const store = useMapApi();
  const mobile = useMap((s) => s.device) === 'mobile';
  const fontsReady = useFontsReady();
  return (
    <div className="pk-map pk-sky" style={mobile ? { display: 'flex', flexDirection: 'column' } : undefined}>
      {mobile ? <MobileHeader /> : null}
      <MapCanvas
        store={store}
        style={mobile ? { height: 'clamp(300px, 51vh, 430px)', flexShrink: 0 } : { position: 'absolute', inset: 0 }}
        backdrop={<Backdrop mobile={mobile} />}
        overlay={(
          <div className="pk-overlay">
            <Pills />
            {mobile && <MobileInSection />}
            {mobile && <LotZoneChips />}
          </div>
        )}
      >
        {fontsReady && <Scene />}
      </MapCanvas>
      {mobile ? <MobileSheet /> : <WebHud />}
    </div>
  );
}

/** Mở thẳng một cấp (?level=map|lot): dựng sẵn cấp cha để nút ← / thu nhỏ hết vẫn lùi đúng. */
function initialFromUrl() {
  const level = new URLSearchParams(window.location.search).get('level');
  const hcm = provinces.PROV.findIndex((p) => p.city);
  const toCity = { level: 'country', sel: hcm, focus: { x: provinces.PROV[hcm].x, y: provinces.PROV[hcm].y } };
  // Bãi có mô hình 3D luôn đứng đầu danh sách (mapModel.toLots) → chỉ số 0.
  const toLot = { level: 'map', sel: 0, focus: { x: city.LOTS[0].x, y: city.LOTS[0].y } };
  if (level === 'map') return { level, stack: [toCity] };
  if (level === 'lot') return { level, stack: [toCity, toLot] };
  return {};
}

export default function Map3DPage() {
  const store = useMemo(() => createMapStore({ device: deviceFor(window.innerWidth), ...initialFromUrl() }), []);
  useEffect(() => startLiveData(store, { twinMeta: TWIN_META }), [store]);
  useEffect(() => {
    document.body.classList.add('pk-map-open');
    return () => document.body.classList.remove('pk-map-open');
  }, []);
  return (
    <MapStoreContext.Provider value={store}>
      <Layout />
    </MapStoreContext.Provider>
  );
}
