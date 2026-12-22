import {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {Activity, AlertTriangle, ArrowUpRight, BarChart3, BellRing, Bot, Camera, CheckCircle2, ChevronDown, CloudCog, Crosshair, Database, Eye, Filter, Gauge, LayoutDashboard, Layers3, LoaderCircle, Map, Menu, MoreHorizontal, Pause, Play, Radio, RefreshCw, ScanLine, Settings, ShieldAlert, ShieldCheck, Siren, Sparkles, Users, Video, WifiOff, X, Zap} from 'lucide-react';
import './styles.css';

// Normalize the configured API base so endpoint paths can be appended safely.
const API_BASE = (import.meta.env.VITE_VISION_API || 'http://127.0.0.1:8000').replace(/\/$/, '');
// Keep scan requests paced without forcing a fixed interval on slow responses.
const SCAN_INTERVAL_MS = 450;

const navigation = [
  ['overview', 'Overview', LayoutDashboard],
  ['cameras', 'Cameras', Video],
  ['alerts', 'Alerts', BellRing],
  ['events', 'Events', Activity],
  ['analytics', 'Analytics', BarChart3],
  ['map', 'Site map', Map],
  ['assistant', 'Safety agent', Bot],
  ['settings', 'Settings', Settings],
];

const cameras = [
  {id: 'CAM-01', name: 'Main Gate', zone: 'North Entrance', status: 'live', reliability: 99.2},
  {id: 'CAM-02', name: 'Loading Bay', zone: 'Logistics', status: 'live', reliability: 98.7},
  {id: 'CAM-03', name: 'Tower Crane', zone: 'East Tower', status: 'live', reliability: 96.1},
  {id: 'CAM-04', name: 'Excavation', zone: 'East Excavation', status: 'alert', reliability: 97.9},
  {id: 'CAM-05', name: 'Concrete Plant', zone: 'Plant', status: 'live', reliability: 99.8},
  {id: 'CAM-06', name: 'Worker Entry', zone: 'South Gate', status: 'live', reliability: 98.1},
  {id: 'CAM-07', name: 'Material Yard', zone: 'Yard', status: 'degraded', reliability: 88.4},
  {id: 'CAM-08', name: 'North Tower', zone: 'North Tower', status: 'degraded', reliability: 71.2},
];

// Illustrative events stay clearly labelled as demo data throughout the UI.
const demoEvents = [
  {id: 1, type: 'critical', title: 'Worker entered machinery zone', zone: 'East Excavation', camera: 'CAM-04', time: '2 min ago', confidence: 96},
  {id: 2, type: 'warning', title: 'Helmet not detected', zone: 'Material Yard', camera: 'CAM-07', time: '7 min ago', confidence: 91},
  {id: 3, type: 'warning', title: 'Camera visibility degraded', zone: 'North Tower', camera: 'CAM-08', time: '11 min ago', confidence: 88},
  {id: 4, type: 'info', title: 'Worker handoff between cameras', zone: 'Loading Bay', camera: 'CAM-02 to CAM-03', time: '16 min ago', confidence: 99},
  {id: 5, type: 'resolved', title: 'Restricted-zone event resolved', zone: 'Concrete Plant', camera: 'CAM-05', time: '22 min ago', confidence: 97},
];

const zones = [
  {name: 'North Entrance', risk: 18, state: 'clear', workers: 6},
  {name: 'Loading Bay', risk: 42, state: 'watch', workers: 9},
  {name: 'East Excavation', risk: 86, state: 'critical', workers: 11},
  {name: 'Tower Crane', risk: 61, state: 'high', workers: 7},
  {name: 'Material Yard', risk: 54, state: 'watch', workers: 8},
  {name: 'Concrete Plant', risk: 23, state: 'clear', workers: 7},
];

const chartData = [
  {time: '06:00', incidents: 2, people: 12}, {time: '08:00', incidents: 4, people: 21},
  {time: '10:00', incidents: 7, people: 35}, {time: '12:00', incidents: 5, people: 42},
  {time: '14:00', incidents: 9, people: 48}, {time: '16:00', incidents: 6, people: 38},
  {time: '18:00', incidents: 3, people: 26}, {time: '20:00', incidents: 2, people: 14},
];

/** Mark illustrative dashboard data without changing the label's text. */
function DemoBadge({label = 'Demo mode'}) {
  return <span className="demo-badge"><i aria-hidden="true" />{label}</span>;
}

/** Wrap dashboard content in the shared panel surface. */
function Panel({children, className = ''}) {
  return <section className={'panel ' + className}>{children}</section>;
}

/** Render a page title, description, demo marker, and optional actions. */
function PageHeader({eyebrow, title, description, label = 'Demo mode', children}) {
  return <header className="page-header">
    <div><span className="eyebrow">{eyebrow}</span><div className="title-row"><h1>{title}</h1><DemoBadge label={label} /></div><p>{description}</p></div>
    {children && <div className="page-actions">{children}</div>}
  </header>;
}

/** Render a panel title, supporting text, and optional action. */
function PanelHeader({title, description, action}) {
  return <div className="panel-header"><div><h2>{title}</h2><p>{description}</p></div>{action}</div>;
}

/** Render a centered empty, loading, or error state with an optional action. */
function EmptyState({icon: Icon, title, description, action}) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={20} /></span><strong>{title}</strong><p>{description}</p>{action}</div>;
}

/** Select a compact status icon for an event severity. */
function EventIcon({type}) {
  if (type === 'critical') return <Siren size={15} />;
  if (type === 'warning') return <AlertTriangle size={15} />;
  if (type === 'resolved') return <CheckCircle2 size={15} />;
  return <Radio size={15} />;
}

function App() {
  const [page, setPage] = useState('overview');
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectedCamera, setSelectedCamera] = useState(cameras[0]);
  const [alertFilter, setAlertFilter] = useState('all');
  const pageName = navigation.find((item) => item[0] === page)?.[1] || 'Overview';
  const selectCamera = (camera, openLive) => {
    setSelectedCamera(camera);
    if (openLive) setPage('overview');
  };
  const pages = {
    overview: <Overview camera={selectedCamera} selectCamera={selectCamera} />,
    cameras: <Cameras camera={selectedCamera} selectCamera={selectCamera} />,
    alerts: <Alerts filter={alertFilter} setFilter={setAlertFilter} />,
    events: <Events />,
    analytics: <Analytics />,
    map: <SiteMap />,
    assistant: <SafetyAgent />,
    settings: <SettingsPage />,
  };

  return <div className="app-shell">
    <aside className={'sidebar ' + (menuOpen ? 'is-open' : '')}>
      <div className="brand-row"><span className="brand-mark"><ShieldCheck size={20} /></span><div><strong>VISION<span>GUARD</span></strong><small>SAFETY INTELLIGENCE</small></div><button className="mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
      <div className="site-card"><div><span>ACTIVE WORKSPACE</span><b>Atlas Construction</b><small><i />Demo site data</small></div><ChevronDown size={16} /></div>
      <nav aria-label="Primary navigation">{navigation.map(([id, label, Icon]) => <button key={id} className={page === id ? 'active' : ''} onClick={() => { setPage(id); setMenuOpen(false); }}><Icon size={18} /><span>{label}</span>{id === 'alerts' && <em>3</em>}</button>)}</nav>
      <div className="sidebar-note"><DemoBadge label="Prototype UI" /><p>Connect an event store to replace illustrative fleet and incident data.</p></div>
    </aside>
    <main className="main">
      <header className="topbar"><button className="mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="breadcrumb"><span>Atlas Construction</span><i>/</i><b>{pageName}</b></div><div className="topbar-status"><span><i />Local workspace</span><DemoBadge label="Prototype" /></div></header>
      <div className="content">{pages[page]}</div>
    </main>
  </div>;
}

function Overview({camera, selectCamera}) {
  const metrics = [
    ['Active cameras', '12 / 14', 'Illustrative fleet status', Camera, 'blue'],
    ['People monitored', '48', 'Illustrative site count', Users, 'violet'],
    ['Open incidents', '03', 'Illustrative event queue', ShieldAlert, 'red'],
    ['Vision reliability', '96.8%', 'Demo 12-minute rollup', Gauge, 'green'],
    ['Site uptime', '99.94%', 'Demo 30-day uptime', Zap, 'cyan'],
  ];
  return <>
    <PageHeader eyebrow="LIVE OPERATIONS" title="Safety command center" description="The webcam detector is live when started; operational widgets are clearly marked as demo data." label="Mixed live + demo" />
    <div className="metric-grid">{metrics.map(([label, value, detail, Icon, tone]) => <div className="metric-card" key={label}><span className={'metric-icon ' + tone}><Icon size={18} /></span><div><small>{label}</small><b>{value}</b><span>{detail}</span></div></div>)}</div>
    <div className="overview-grid"><CameraPanel camera={camera} /><AgentInsight /><RecentEvents /></div>
    <div className="dashboard-grid">
      <Panel className="activity-panel"><PanelHeader title="Safety activity" description="Illustrative incidents and monitored people" action={<DemoBadge />} /><div className="chart-wrap"><ResponsiveContainer width="100%" height={245}><AreaChart data={chartData}><defs><linearGradient id="peopleGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#6f8cff" stopOpacity=".36" /><stop offset="100%" stopColor="#6f8cff" stopOpacity="0" /></linearGradient></defs><CartesianGrid stroke="#1d2b3b" vertical={false} /><XAxis dataKey="time" tick={{fill: '#8191a4', fontSize: 11}} axisLine={false} tickLine={false} /><YAxis tick={{fill: '#8191a4', fontSize: 11}} axisLine={false} tickLine={false} /><Tooltip contentStyle={{background: '#0d1723', border: '1px solid #2a3a4e', borderRadius: 10}} /><Area type="monotone" dataKey="people" stroke="#7697ff" strokeWidth={2.5} fill="url(#peopleGradient)" /><Area type="monotone" dataKey="incidents" stroke="#ff6d79" strokeWidth={2} fill="none" /></AreaChart></ResponsiveContainer></div></Panel>
      <Panel className="mini-map-panel"><PanelHeader title="Site safety map" description="Illustrative zone risk model" action={<DemoBadge />} /><div className="mini-map"><div className="map-grid" />{zones.slice(0, 4).map((zone, index) => <span className={'map-dot ' + zone.state} style={{left: (15 + (index % 2) * 48) + '%', top: (22 + Math.floor(index / 2) * 48) + '%'}} key={zone.name}>{zone.risk}</span>)}</div><div className="zone-summary">{zones.slice(0, 4).map((zone) => <div key={zone.name}><i className={'status-dot ' + zone.state} /><b>{zone.name}</b><small>{zone.workers} workers</small><strong>{zone.risk}%</strong></div>)}</div></Panel>
    </div>
    <Panel className="fleet-panel"><PanelHeader title="Camera fleet" description="Illustrative fleet health. Selecting a row changes the webcam context." action={<DemoBadge label="Demo fleet" />} /><div className="camera-table">{cameras.slice(0, 5).map((item) => <button className="camera-row" key={item.id} onClick={() => selectCamera(item)} aria-label={'Open ' + item.name + ' camera context'}><span className="camera-symbol"><Video size={16} /></span><span><b>{item.id} {item.name}</b><small>{item.zone}</small></span><span className={'status-chip ' + item.status}>{item.status}</span><span className="reliability"><small>Reliability</small><b>{item.reliability}%</b><i><em style={{width: item.reliability + '%'}} /></i></span><ArrowUpRight size={15} /></button>)}</div></Panel>
  </>;
}

function CameraPanel({camera}) {
  // Keep media elements and asynchronous request handles outside React state.
  const videoRef = useRef(null);
  const overlayRef = useRef(null);
  const captureRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const scanAbortRef = useRef(null);
  const healthAbortRef = useRef(null);
  const sequenceRef = useRef(0);
  const lastResultRef = useRef(0);
  const animationRef = useRef(null);
  const mountedRef = useRef(false);
  const previousCameraRef = useRef(camera.id);
  const [cameraState, setCameraState] = useState('idle');
  const [scanning, setScanning] = useState(true);
  const [detections, setDetections] = useState([]);
  const [visibility, setVisibility] = useState(0);
  const [latency, setLatency] = useState(0);
  const [fps, setFps] = useState(0);
  const [device, setDevice] = useState('--');
  const [backend, setBackend] = useState({state: 'checking', message: 'Checking vision API'});
  const [error, setError] = useState('');

  const releaseCamera = () => {
    sequenceRef.current += 1;
    window.clearTimeout(scanTimerRef.current);
    scanAbortRef.current?.abort();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  };
  const stopCamera = () => {
    releaseCamera();
    setCameraState('idle');
    setDetections([]);
    setLatency(0);
    setFps(0);
    setError('');
  };
  // Refresh readiness without leaving an old health request active.
  const checkBackend = async () => {
    healthAbortRef.current?.abort();
    const controller = new AbortController();
    healthAbortRef.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 3000);
    try {
      const response = await fetch(API_BASE + '/api/health', {signal: controller.signal});
      const payload = await response.json();
      if (!response.ok || payload.ok !== true) throw new Error(payload.error || 'Vision service is not ready.');
      if (mountedRef.current) {
        setBackend({state: 'online', message: 'Vision API online'});
        setDevice(payload.device || '--');
      }
    } catch (requestError) {
      if (requestError.name !== 'AbortError' && mountedRef.current) setBackend({state: 'offline', message: 'Vision API offline'});
    } finally {
      window.clearTimeout(timeout);
    }
  };
  // Ignore a late camera stream if the user stops or switches the camera.
  const startCamera = async () => {
    releaseCamera();
    const sequence = sequenceRef.current;
    setCameraState('starting');
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
      const stream = await navigator.mediaDevices.getUserMedia({video: {width: {ideal: 1280}, height: {ideal: 720}}, audio: false});
      if (sequence !== sequenceRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      if (sequence === sequenceRef.current) setCameraState('live');
    } catch (cameraError) {
      const message = cameraError?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser, then try again.' : cameraError?.name === 'NotFoundError' ? 'No camera was found. Connect a webcam and try again.' : 'The camera could not be started. Close any other app using it and retry.';
      if (sequence === sequenceRef.current) {
        setCameraState('error');
        setError(message);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    checkBackend();
    const interval = window.setInterval(checkBackend, 10000);
    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      healthAbortRef.current?.abort();
      releaseCamera();
    };
  }, []);
  useEffect(() => {
    if (previousCameraRef.current !== camera.id) {
      previousCameraRef.current = camera.id;
      stopCamera();
    }
  }, [camera.id]);
  useEffect(() => {
    if (cameraState !== 'live' || !scanning) return undefined;
    let cancelled = false;
    // Capture JPEG frames, then pace the next request from elapsed work time.
    const scan = async () => {
      const startedAt = performance.now();
      const video = videoRef.current;
      if (cancelled || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      const canvas = captureRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72));
      if (!frame || cancelled) return;
      const controller = new AbortController();
      scanAbortRef.current = controller;
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(API_BASE + '/api/detect', {method: 'POST', headers: {'Content-Type': 'image/jpeg'}, body: frame, signal: controller.signal});
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Vision API request failed.');
        if (!cancelled) {
          const now = performance.now();
          setDetections(payload.detections || []);
          setVisibility(Number.isFinite(payload.visibility) ? payload.visibility : 0);
          setLatency(Math.round(payload.inference_ms || 0));
          setDevice(payload.device || device);
          setFps(lastResultRef.current ? Math.round(1000 / (now - lastResultRef.current)) : 0);
          lastResultRef.current = now;
          setBackend({state: 'online', message: 'Vision API online'});
          setError('');
        }
      } catch (scanError) {
        if (!cancelled && scanError.name !== 'AbortError') {
          setBackend({state: 'offline', message: 'Vision API offline'});
          setError(scanError.message || 'The camera preview is running, but AI scanning is unavailable.');
        }
      } finally {
        window.clearTimeout(timeout);
        if (!cancelled) scanTimerRef.current = window.setTimeout(scan, Math.max(120, SCAN_INTERVAL_MS - (performance.now() - startedAt)));
      }
    };
    scan();
    return () => {
      cancelled = true;
      window.clearTimeout(scanTimerRef.current);
      scanAbortRef.current?.abort();
    };
  }, [cameraState, scanning]);
  useEffect(() => {
    // Redraw boxes continuously so the overlay follows the video dimensions.
    const draw = () => {
      const video = videoRef.current;
      const overlay = overlayRef.current;
      if (video && overlay && video.videoWidth && video.videoHeight) {
        if (overlay.width !== video.videoWidth || overlay.height !== video.videoHeight) {
          overlay.width = video.videoWidth;
          overlay.height = video.videoHeight;
        }
        const context = overlay.getContext('2d');
        context.clearRect(0, 0, overlay.width, overlay.height);
        detections.forEach((detection) => {
          const box = detection.box;
          const color = detection.label === 'person' ? '#52e19a' : '#f5c35a';
          const label = detection.label.toUpperCase() + ' ' + Math.round(detection.confidence * 100) + '%';
          context.strokeStyle = color;
          context.lineWidth = Math.max(2, overlay.width / 640);
          context.strokeRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);
          context.font = Math.max(13, overlay.width / 75) + 'px Arial';
          const labelWidth = context.measureText(label).width + 14;
          context.fillStyle = color;
          context.fillRect(box[0], Math.max(0, box[1] - 28), labelWidth, 28);
          context.fillStyle = '#07100c';
          context.fillText(label, box[0] + 7, Math.max(18, box[1] - 9));
        });
      }
      animationRef.current = requestAnimationFrame(draw);
    };
    animationRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animationRef.current);
  }, [detections]);

  const isLive = cameraState === 'live';
  const healthClass = backend.state === 'online' ? 'online' : backend.state === 'offline' ? 'offline' : 'checking';
  return <Panel className="camera-panel">
    <div className="camera-top"><div><b><i className={'live-pulse ' + (isLive ? '' : 'idle')} />{camera.id} {camera.name}</b><small>{camera.zone} - browser webcam - YOLO11</small></div><div className="camera-actions"><button className="primary-button" onClick={isLive ? stopCamera : startCamera} disabled={cameraState === 'starting'}>{cameraState === 'starting' ? <LoaderCircle className="spin" size={15} /> : isLive ? <Pause size={15} /> : <Play size={15} />}{cameraState === 'starting' ? 'Starting camera' : isLive ? 'Stop webcam' : 'Start webcam'}</button><button className="icon-button" onClick={() => setScanning((value) => !value)} disabled={!isLive} aria-label={scanning ? 'Pause AI scanning' : 'Resume AI scanning'}>{scanning ? <Pause size={16} /> : <Play size={16} />}</button><button className="icon-button" onClick={checkBackend} aria-label="Refresh backend status"><RefreshCw size={16} /></button></div></div>
    <div className={'camera-feed ' + (isLive ? 'has-video' : '')}>
      {(cameraState === 'live' || cameraState === 'starting') && <><video ref={videoRef} muted playsInline /><canvas ref={overlayRef} className="detection-overlay" />{isLive && <div className="feed-overlay"><span><Radio size={13} />{scanning ? 'LIVE AI SCAN' : 'CAMERA LIVE - SCAN PAUSED'}</span><span><Crosshair size={13} />{detections.length} objects</span><span><Eye size={13} />{visibility}% visibility</span></div>}</>}
      {cameraState === 'starting' && <EmptyState icon={LoaderCircle} title="Starting your camera" description="Waiting for the browser camera stream." />}
      {cameraState === 'error' && <EmptyState icon={WifiOff} title="Camera unavailable" description={error} action={<button className="secondary-button" onClick={startCamera}>Try again</button>} />}
      {cameraState === 'idle' && <EmptyState icon={Camera} title="Webcam preview is off" description="Start the webcam to send live JPEG frames to the YOLO11 detector." action={<button className="primary-button" onClick={startCamera}><Play size={15} />Start webcam</button>} />}
      <span className="feed-label">{camera.id} {isLive ? 'LIVE CAMERA' : 'NO CAMERA FEED'}</span>
    </div>
    <canvas ref={captureRef} className="capture-canvas" />
    <div className="live-metrics"><span className={'health-badge ' + healthClass}>{backend.state === 'online' ? <CheckCircle2 size={13} /> : backend.state === 'offline' ? <WifiOff size={13} /> : <LoaderCircle className="spin" size={13} />}{backend.message}</span><span><b>AI FPS</b>{fps || '--'}</span><span><b>Latency</b>{latency ? latency + ' ms' : '--'}</span><span><b>Device</b>{device}</span></div>
    {backend.state === 'offline' && <div className="error-banner"><WifiOff size={16} /><div><b>Vision API is offline</b><span>Start the FastAPI backend on port 8000, then refresh the connection.</span></div><button onClick={checkBackend}>Retry</button></div>}
    {error && isLive && backend.state !== 'offline' && <div className="error-banner compact"><AlertTriangle size={16} /><span>{error}</span></div>}
  </Panel>;
}

function AgentInsight() {
  return <Panel className="agent-panel"><PanelHeader title="Safety agent" description="Illustrative response workflow" action={<DemoBadge />} /><div className="agent-orbit"><i className="orbit one" /><i className="orbit two" /><span className="agent-core"><Bot size={27} /><small>AGENT</small></span><b className="orbit-label a">SEE</b><b className="orbit-label b">REASON</b><b className="orbit-label c">ACT</b></div><div className="insight-card"><span className="event-symbol critical"><AlertTriangle size={16} /></span><div><b>Sample high-risk event</b><p>This card becomes real after connecting rules and an event store.</p><small>Demo confidence 96%</small></div></div></Panel>;
}

function EventRow({event}) {
  return <div className="event-row"><span className={'event-symbol ' + event.type}><EventIcon type={event.type} /></span><div><b>{event.title}</b><span>{event.zone} - {event.camera}</span><small>{event.time} - {event.confidence}% confidence</small></div><MoreHorizontal size={16} /></div>;
}

function RecentEvents() {
  return <Panel className="recent-events"><PanelHeader title="Recent AI events" description="Illustrative event stream" action={<DemoBadge />} /><div className="event-list">{demoEvents.slice(0, 4).map((event) => <EventRow event={event} key={event.id} />)}</div></Panel>;
}

function Cameras({camera, selectCamera}) {
  return <><PageHeader eyebrow="INFRASTRUCTURE" title="Camera fleet" description="Fleet cards use illustrative data. Selecting a card changes the context for the real browser webcam view." label="Demo fleet" /><div className="camera-grid">{cameras.map((item) => <article className={'camera-card ' + (camera.id === item.id ? 'selected' : '')} key={item.id}><div className="camera-thumbnail"><span className={'status-chip ' + item.status}>{item.status}</span><b>{item.id}</b><Video size={30} /></div><div className="camera-card-body"><div><b>{item.name}</b><small>{item.zone}</small></div><MoreHorizontal size={17} /></div><div className="camera-card-stats"><span><Eye size={13} />{item.reliability}% reliability</span><span><Radio size={13} />Illustrative</span></div><button className="secondary-button full-width" onClick={() => selectCamera(item, true)}><Camera size={14} />Open live webcam</button></article>)}</div></>;
}

function Alerts({filter, setFilter}) {
  const visibleEvents = demoEvents.filter((event) => filter === 'all' || event.type === filter);
  return <><PageHeader eyebrow="RESPONSE CENTER" title="Alerts" description="Illustrative alert cards are labelled until they are backed by a rule engine." label="Demo alerts"><div className="segmented-control">{['all', 'critical', 'warning'].map((item) => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item === 'all' ? 'All' : item[0].toUpperCase() + item.slice(1)}</button>)}</div></PageHeader>{visibleEvents.length ? <div className="alert-grid">{visibleEvents.map((event) => <article className={'alert-card ' + event.type} key={event.id}><div className="alert-card-top"><span className={'event-symbol ' + event.type}><EventIcon type={event.type} /></span><small>{event.time}</small></div><h2>{event.title}</h2><p>{event.zone} - {event.camera}</p><div className="evidence-placeholder"><ScanLine size={20} /><span>Demo evidence placeholder</span></div><div className="confidence-line"><span>Demo confidence</span><b>{event.confidence}%</b><i><em style={{width: event.confidence + '%'}} /></i></div></article>)}</div> : <Panel><EmptyState icon={Filter} title="No matching demo alerts" description="Choose another filter to view illustrative alert states." /></Panel>}</>;
}

function Events() {
  return <><PageHeader eyebrow="AUDIT TRAIL" title="Event timeline" description="This is a presentation-only audit trail until event persistence is connected." label="Demo timeline" /><Panel className="timeline-panel"><PanelHeader title="Illustrative event history" description="The backend performs frame detection only; it does not save events." action={<DemoBadge />} />{demoEvents.concat(demoEvents).map((event, index) => <div className="timeline-row" key={event.id + '-' + index}><i className={'timeline-line ' + event.type} /><span className={'event-symbol ' + event.type}><EventIcon type={event.type} /></span><div><b>{event.title}</b><span>{event.zone} - {event.camera}</span><small>Visual evidence and response action would be recorded here.</small></div><time>{index < 5 ? event.time : 'Today 09:42'}</time></div>)}</Panel></>;
}

function Analytics() {
  return <><PageHeader eyebrow="SITE INTELLIGENCE" title="Safety analytics" description="Charts are sample data, not measurements from the live detector." label="Demo analytics" /><div className="analytics-grid"><Panel className="large-chart"><PanelHeader title="Incidents and site activity" description="Illustrative correlation over a day" action={<DemoBadge />} /><div className="chart-wrap large"><ResponsiveContainer width="100%" height={310}><BarChart data={chartData}><CartesianGrid stroke="#1d2b3b" vertical={false} /><XAxis dataKey="time" tick={{fill: '#8191a4', fontSize: 11}} axisLine={false} tickLine={false} /><YAxis tick={{fill: '#8191a4', fontSize: 11}} axisLine={false} tickLine={false} /><Tooltip contentStyle={{background: '#0d1723', border: '1px solid #2a3a4e', borderRadius: 10}} /><Bar dataKey="people" fill="#6e8eff" radius={[5, 5, 0, 0]} /><Bar dataKey="incidents" fill="#ff6d79" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></Panel><Panel className="score-panel"><PanelHeader title="Safety posture" description="Illustrative composite signal" action={<DemoBadge />} /><div className="score-ring"><div><b>82</b><span>/100</span></div></div><div className="score-grid"><span>Visibility <b>94</b></span><span>Response <b>88</b></span><span>Coverage <b>92</b></span><span>Incidents <b>71</b></span></div></Panel><Panel className="hotspot-panel"><PanelHeader title="Recurring hotspots" description="Illustrative ranking" action={<DemoBadge />} /><div className="hotspot-list">{[...zones].sort((a, b) => b.risk - a.risk).map((zone, index) => <div key={zone.name}><span>{index + 1}</span><div><b>{zone.name}</b><small>Demo incident pattern</small></div><strong>{zone.risk}%</strong></div>)}</div></Panel></div></>;
}

function SiteMap() {
  return <><PageHeader eyebrow="SPATIAL INTELLIGENCE" title="Site safety map" description="Zone positions and risks are illustrative until a real map and rules engine are connected." label="Demo map" /><div className="map-layout"><Panel className="site-map-panel"><div className="map-toolbar"><span><i />Illustrative site state</span><div><Layers3 size={16} /><Map size={16} /></div></div><div className="site-map"><div className="map-grid" /><div className="site-block a">MATERIAL YARD</div><div className="site-block b">TOWER A</div><div className="site-block c">CONCRETE PLANT</div><div className="site-block d">EXCAVATION</div>{zones.map((zone, index) => <span className={'site-node ' + zone.state} style={{left: (12 + (index % 3) * 35) + '%', top: (18 + Math.floor(index / 3) * 47) + '%'}} key={zone.name}><b>{zone.risk}</b><small>{zone.name}</small></span>)}<div className="map-legend"><span><i className="clear" />Clear</span><span><i className="watch" />Watch</span><span><i className="critical" />Critical</span></div></div></Panel><Panel className="zone-panel"><PanelHeader title="Zone status" description="Illustrative values" action={<DemoBadge />} />{zones.map((zone) => <div className="zone-row" key={zone.name}><span className={'zone-icon ' + zone.state}><Map size={15} /></span><div><b>{zone.name}</b><small>{zone.workers} demo workers</small></div><strong>{zone.risk}%</strong></div>)}</Panel></div></>;
}

function SafetyAgent() {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([{role: 'agent', text: 'I am a demo Safety Agent. Connect verified events, policies, and a model provider before using this area for operational decisions.'}]);
  const send = () => {
    const question = input.trim();
    if (!question) return;
    setMessages((current) => current.concat({role: 'user', text: question}, {role: 'agent', text: 'Demo response: the current app has no persisted event stream. A production agent should cite verified detections, policy versions, timestamps, and evidence links.'}));
    setInput('');
  };
  return <><PageHeader eyebrow="AGENTIC OPERATIONS" title="Safety agent" description="An honest, scripted prototype experience until grounded data and an LLM workflow are integrated." label="Demo agent" /><div className="assistant-layout"><Panel className="chat-panel"><div className="chat-header"><span className="agent-avatar"><Sparkles size={19} /></span><div><b>VisionGuard Safety Agent</b><small>Demo response mode - no live site decisions</small></div><DemoBadge /></div><div className="messages">{messages.map((message, index) => <div className={'message ' + message.role} key={index}>{message.text}</div>)}</div><div className="suggestions"><button onClick={() => setInput('Why was the latest incident escalated?')}>Why was the latest incident escalated?</button><button onClick={() => setInput('Which zone needs attention?')}>Which zone needs attention?</button></div><div className="chat-input"><input value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && send()} placeholder="Ask a demo question" /><button onClick={send} aria-label="Send question"><ArrowUpRight size={18} /></button></div></Panel><Panel className="grounding-panel"><PanelHeader title="Production grounding" description="Required before this feature can make operational claims." /><GroundingRow icon={Database} title="Event store" detail="Not connected" /><GroundingRow icon={Video} title="Camera registry" detail="Demo-only fleet" /><GroundingRow icon={Map} title="Zone policies" detail="Not connected" /><GroundingRow icon={CloudCog} title="Inference audit trail" detail="Not connected" /></Panel></div></>;
}

function GroundingRow({icon: Icon, title, detail}) {
  return <div className="grounding-row"><Icon size={17} /><div><b>{title}</b><small>{detail}</small></div><DemoBadge label="Pending" /></div>;
}

function SettingsPage() {
  const [policies, setPolicies] = useState([
    {id: 'zone', title: 'Restricted-zone persistence', detail: 'Require 2.0 seconds before confirmation', enabled: true},
    {id: 'ppe', title: 'PPE verification', detail: 'Treat uncertain PPE as unknown', enabled: true},
    {id: 'visibility', title: 'Visibility guard', detail: 'Pause autonomous decisions below 45%', enabled: true},
    {id: 'review', title: 'Human escalation', detail: 'Require review for critical events', enabled: true},
  ]);
  const toggle = (id) => setPolicies((items) => items.map((item) => item.id === id ? {...item, enabled: !item.enabled} : item));
  return <><PageHeader eyebrow="CONTROL PLANE" title="Settings" description="These prototype preferences are local only and are not enforced by backend safety rules." label="Demo settings" /><div className="settings-grid"><Panel className="settings-panel"><PanelHeader title="Safety policy drafts" description="Visual prototype controls" action={<DemoBadge />} />{policies.map((policy) => <div className="setting-row" key={policy.id}><div><b>{policy.title}</b><small>{policy.detail}</small></div><button className={'toggle ' + (policy.enabled ? 'on' : '')} onClick={() => toggle(policy.id)} aria-pressed={policy.enabled} aria-label={'Toggle ' + policy.title}><i /></button></div>)}</Panel><Panel className="settings-panel"><PanelHeader title="Privacy and retention" description="Production policy recommendations" /><div className="setting-row"><div><b>Face recognition</b><small>Disabled; not implemented</small></div><DemoBadge label="Safe default" /></div><div className="setting-row"><div><b>Evidence retention</b><small>No images or events are persisted</small></div><DemoBadge label="Not connected" /></div><div className="setting-row"><div><b>Worker identifiers</b><small>No identity tracking in this prototype</small></div><DemoBadge label="Not collected" /></div></Panel></div></>;
}

createRoot(document.getElementById('root')).render(<App />);
