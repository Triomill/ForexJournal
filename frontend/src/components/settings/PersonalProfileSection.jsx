import { useEffect, useRef, useState } from 'react';
import { Calendar, Camera, Trash2, Upload, X, ZoomIn } from 'lucide-react';
import { SettingField } from './SettingsPrimitives.jsx';

function AvatarCropModal({ imageSrc, onCancel, onSaveCropped }) {
  const [zoom, setZoom] = useState(1.15);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const imgRef = useRef(null);
  const canvasRef = useRef(null);
  const draggingRef = useRef(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      drawPreview();
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    drawPreview();
  }, [zoom, offsetX, offsetY]);

  function drawPreview() {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);

    const minDim = Math.min(img.width, img.height);
    const scale = (size / minDim) * zoom;
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const dx = (size - drawW) / 2 + offsetX;
    const dy = (size - drawH) / 2 + offsetY;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  function handlePointerDown(e) {
    draggingRef.current = { x: e.clientX, y: e.clientY, startX: offsetX, startY: offsetY };
  }

  function handlePointerMove(e) {
    if (!draggingRef.current) return;
    const dx = e.clientX - draggingRef.current.x;
    const dy = e.clientY - draggingRef.current.y;
    setOffsetX(Math.max(-90, Math.min(90, draggingRef.current.startX + dx)));
    setOffsetY(Math.max(-90, Math.min(90, draggingRef.current.startY + dy)));
  }

  function handlePointerUp() {
    draggingRef.current = null;
  }

  function handleConfirmCrop() {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = 160;
    outCanvas.height = 160;
    const ctx = outCanvas.getContext('2d');
    const img = imgRef.current;
    if (img) {
      const size = 160;
      const previewScale = 160 / 220;
      const minDim = Math.min(img.width, img.height);
      const scale = (size / minDim) * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (size - drawW) / 2 + offsetX * previewScale;
      const dy = (size - drawH) / 2 + offsetY * previewScale;
      ctx.drawImage(img, dx, dy, drawW, drawH);
    }
    const dataUrl = outCanvas.toDataURL('image/jpeg', 0.84);
    onSaveCropped(dataUrl);
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Crop profile photo" onClick={onCancel}>
      <div className="panel panel-pad" style={{ maxWidth: 380, width: '100%' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <strong style={{ fontSize: '0.98rem' }}>Adjust &amp; Crop Photo</strong>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} aria-label="Close cropper">
            <X size={15} />
          </button>
        </div>

        <div
          style={{
            position: 'relative',
            width: 220,
            height: 220,
            margin: '0 auto 14px',
            borderRadius: '50%',
            overflow: 'hidden',
            border: '2px solid var(--accent-primary)',
            cursor: 'grab',
            background: 'var(--bg-subtle)',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <canvas ref={canvasRef} width={220} height={220} style={{ display: 'block', width: 220, height: 220 }} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <ZoomIn size={14} className="muted" />
          <input
            type="range"
            min="1"
            max="2.5"
            step="0.05"
            value={zoom}
            aria-label="Zoom image"
            onChange={(e) => setZoom(Number(e.target.value))}
            style={{ flex: 1, accentColor: 'var(--accent-primary)' }}
          />
          <span className="mono-num muted" style={{ fontSize: '0.74rem', minWidth: 34 }}>
            {zoom.toFixed(1)}x
          </span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleConfirmCrop}>
            Apply Crop
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PersonalProfileSection({
  user,
  isDemoUser,
  avatarDataUrl,
  setAvatarDataUrl,
  firstName,
  setFirstName,
  lastName,
  setLastName,
  displayName,
  setDisplayName,
  bio,
  setBio,
  country,
  setCountry,
  location,
  setLocation,
  highlightedKey,
}) {
  const fileInputRef = useRef(null);
  const [cropSource, setCropSource] = useState(null);
  const [avatarError, setAvatarError] = useState('');

  const avatarInitial = String(displayName || user?.displayName || 'T').trim().charAt(0).toUpperCase();

  function handleFileChange(e) {
    setAvatarError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setAvatarError('Please select a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Image file must be under 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setCropSource(String(reader.result || ''));
    reader.readAsDataURL(file);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Editorial Profile Dossier & Photo Upload */}
      <section
        className={`vset-dossier fx-zone-editorial ${highlightedKey === 'prof-avatar' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="prof-avatar"
      >
        <div className="vset-dossier-left">
          <div className="vset-avatar-frame" aria-hidden="true">
            {avatarDataUrl ? (
              <img src={avatarDataUrl} alt="" className="vset-avatar-img" />
            ) : (
              <span>{avatarInitial}</span>
            )}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '1.14rem' }}>
                {displayName || user?.displayName || 'Trader'}
              </strong>
              <span className="tag tag-info">{user?.role || 'TRADER'}</span>
              {isDemoUser && <span className="tag tag-caution">Demo Sandbox</span>}
            </div>
            <p className="muted" style={{ fontSize: '0.78rem', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Calendar size={12} />
              <span>
                Member since {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
              </span>
              {country || location ? (
                <span>· {[location, country].filter(Boolean).join(', ')}</span>
              ) : null}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            {avatarDataUrl ? <Camera size={13} /> : <Upload size={13} />}
            <span>{avatarDataUrl ? 'Replace Photo' : 'Upload Photo'}</span>
          </button>
          {avatarDataUrl && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setAvatarDataUrl('')}
            >
              <Trash2 size={13} />
              <span>Remove</span>
            </button>
          )}
        </div>
      </section>

      {avatarError && <div className="desk-alert error">{avatarError}</div>}

      {/* Identity & Public Details */}
      <section
        className={`vset-panel ${highlightedKey === 'prof-identity' ? 'is-highlighted-panel' : ''}`}
        data-setting-row="prof-identity"
      >
        <div className="vset-panel-head">
          <h3>Personal Information</h3>
          <p>Update your name, workspace display label, short bio, and optional location.</p>
        </div>

        <div className="form-grid-2" style={{ marginTop: 12 }}>
          <div className="field">
            <label htmlFor="prof-first-name">First Name</label>
            <input
              id="prof-first-name"
              className="input"
              maxLength={60}
              placeholder="e.g. Alex"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="prof-last-name">Last Name</label>
            <input
              id="prof-last-name"
              className="input"
              maxLength={60}
              placeholder="e.g. Morgan"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
        </div>

        <div className="vset-list" style={{ marginTop: 14 }}>
          <SettingField
            title="Display Name"
            badge={{ text: 'Required', tone: 'is-live' }}
            description="Shown across top navigation, profile menu, and exported statements (2–100 chars)."
            htmlFor="prof-name"
          >
            <input
              id="prof-name"
              className="input"
              required
              minLength={2}
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </SettingField>

          <SettingField
            stacked
            title="Trader Bio (Optional)"
            badge={{ text: `${bio.length}/280`, tone: 'is-note' }}
            description="Short personal note displayed on your workspace dossier."
            htmlFor="prof-bio"
          >
            <textarea
              id="prof-bio"
              className="textarea"
              rows={3}
              maxLength={280}
              placeholder="Focus areas, preferred market sessions, or desk notes…"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </SettingField>

          <SettingField
            title="Country &amp; City (Optional)"
            badge={{ text: 'Optional', tone: 'is-note' }}
            description="Optional geographic context saved in your personal profile."
          >
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input
                id="prof-country"
                aria-label="Country"
                className="input"
                maxLength={64}
                placeholder="Country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              />
              <input
                id="prof-location"
                aria-label="City or region"
                className="input"
                maxLength={64}
                placeholder="City / Region"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
          </SettingField>
        </div>
      </section>

      {cropSource && (
        <AvatarCropModal
          imageSrc={cropSource}
          onCancel={() => setCropSource(null)}
          onSaveCropped={(croppedUrl) => {
            setAvatarDataUrl(croppedUrl);
            setCropSource(null);
          }}
        />
      )}
    </div>
  );
}
