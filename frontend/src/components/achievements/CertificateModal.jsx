import { useEffect, useState } from 'react';
import { Download, ScrollText, X } from 'lucide-react';
import { api, getAccessToken, refreshAccessToken } from '../../api/client.js';
import AuthenticatedImage from '../AuthenticatedImage.jsx';
import BrandLogo from '../BrandLogo.jsx';

async function fetchAuthenticatedBlob(url) {
  let token = getAccessToken();
  let res = await fetch(url, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (res.status === 401) {
    const refreshed = await refreshAccessToken();
    token = refreshed?.accessToken;
    if (token) {
      res = await fetch(url, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  }
  if (!res.ok) throw new Error('Could not load certificate file.');
  return res.blob();
}

/**
 * Lightbox viewer & uploader for real Prop Firm / Broker certificates (PNG, JPEG, WebP, or PDF).
 */
export default function CertificateModal({ item, onClose, onUpdated }) {
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [pdfBlobUrl, setPdfBlobUrl] = useState(null);

  const hasCert = Boolean(item?.hasCertificate || item?.certificateUrl || item?.screenshotDataUrl);
  const isPdf = item?.certificateMimeType === 'application/pdf';
  const rawUrl = item?.screenshotDataUrl || item?.certificateUrl || null;
  const isLocalStream = Boolean(rawUrl && String(rawUrl).startsWith('/api/achievements/'));

  useEffect(() => {
    let active = true;
    let created = null;
    setPdfBlobUrl(null);

    if (hasCert && isPdf && isLocalStream) {
      fetchAuthenticatedBlob(rawUrl)
        .then((blob) => {
          created = URL.createObjectURL(blob);
          if (active) setPdfBlobUrl(created);
          else URL.revokeObjectURL(created);
        })
        .catch(() => {
          if (active) setError('Could not load PDF preview.');
        });
    }

    return () => {
      active = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [hasCert, isPdf, isLocalStream, rawUrl]);

  if (!item) return null;

  async function uploadCertificateFile(file) {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.achievements.uploadCertificate(item.id, formData);
      if (onUpdated) await onUpdated();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to upload certificate.');
    } finally {
      setUploading(false);
    }
  }

  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (file) uploadCertificateFile(file);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) uploadCertificateFile(file);
  }

  async function handleRemoveCertificate() {
    setError('');
    setRemoving(true);
    try {
      await api.achievements.deleteCertificate(item.id);
      if (onUpdated) await onUpdated();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not remove certificate.');
    } finally {
      setRemoving(false);
    }
  }

  async function handleDownload() {
    if (!rawUrl) return;
    setDownloading(true);
    setError('');
    try {
      const safeName = String(item.title || 'certificate')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      const ext = isPdf ? 'pdf' : item.certificateMimeType === 'image/jpeg' ? 'jpg' : 'png';

      if (isLocalStream) {
        const blob = await fetchAuthenticatedBlob(rawUrl);
        const objUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = `${safeName}.${ext}`;
        a.click();
        URL.revokeObjectURL(objUrl);
      } else {
        const a = document.createElement('a');
        a.href = rawUrl;
        a.download = `${safeName}.${ext}`;
        a.click();
      }
    } catch (err) {
      setError(err.message || 'Download failed.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Certificate Vault Viewer"
      onClick={onClose}
    >
      <div className="modal-panel ach-cert-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ marginBottom: '0.85rem' }}>
          <div className="account-card-identity">
            <BrandLogo name={item.firmOrAccount || item.firmName || 'LIVE_ACCOUNT'} size={36} />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{item.title}</h2>
              <p className="muted" style={{ fontSize: '0.8rem', margin: '0.14rem 0 0' }}>
                {item.accountName ? `${item.accountName} · ` : ''}
                {item.firmOrAccount || item.firmName || 'Verified Record'} · {item.achievedDate}
                {item.amountOrMetric ? ` · ${item.amountOrMetric}` : ''}
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={15} />
          </button>
        </div>

        {error && (
          <div className="alert alert-error" style={{ marginBottom: '0.85rem' }}>
            {error}
          </div>
        )}

        {hasCert ? (
          <div className="ach-lightbox-stage">
            {isPdf ? (
              pdfBlobUrl ? (
                <iframe
                  title={item.title}
                  src={pdfBlobUrl}
                  style={{
                    width: '100%',
                    height: '58vh',
                    border: 'none',
                    borderRadius: '8px',
                    background: '#ffffff',
                  }}
                />
              ) : (
                <div className="loading-state">Loading PDF certificate...</div>
              )
            ) : isLocalStream ? (
              <AuthenticatedImage
                src={rawUrl}
                alt={`${item.title} certificate`}
                className="ach-lightbox-img"
              />
            ) : (
              <img
                src={rawUrl}
                alt={`${item.title} certificate`}
                className="ach-lightbox-img"
              />
            )}
          </div>
        ) : (
          <label
            className={`ach-upload-dropzone${dragging ? ' is-dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              onChange={handleFileSelect}
              disabled={uploading}
              style={{ display: 'none' }}
            />
            <span className="ach-upload-icon" aria-hidden="true">
              <ScrollText size={24} />
            </span>
            <strong>
              {uploading ? 'Uploading certificate...' : 'Drag & Drop or Click to Upload Official Certificate'}
            </strong>
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              Attach your Prop Firm pass / payout certificate or broker statement (PNG, JPEG, WebP, or PDF up to 10 MB)
            </span>
          </label>
        )}

        <div className="modal-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap', marginTop: '1rem' }}>
          <div className="actions-row" style={{ flexWrap: 'wrap' }}>
            {item.source === 'DB' && (
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={handleFileSelect}
                  disabled={uploading}
                  style={{ display: 'none' }}
                />
                {uploading ? 'Uploading...' : hasCert ? 'Replace File' : '+ Attach File'}
              </label>
            )}
            {hasCert && item.source === 'DB' && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleRemoveCertificate}
                disabled={removing}
              >
                {removing ? 'Removing...' : 'Remove File'}
              </button>
            )}
          </div>

          <div className="actions-row">
            {hasCert && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleDownload}
                disabled={downloading}
              >
                {downloading ? (
                  'Downloading...'
                ) : (
                  <span className="inline-flex-icon">
                    <Download size={14} aria-hidden="true" />
                    <span>Download File</span>
                  </span>
                )}
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
