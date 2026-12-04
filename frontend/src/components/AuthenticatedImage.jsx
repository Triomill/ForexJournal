import { useEffect, useState } from 'react';
import { getAccessToken, refreshAccessToken } from '../api/client.js';

/**
 * Loads private authenticated screenshots via Bearer JWT and renders an ObjectURL blob.
 */
export default function AuthenticatedImage({ src, alt, className = 'screenshot-thumb' }) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = null;

    async function load() {
      setFailed(false);
      try {
        let token = getAccessToken();
        let res = await fetch(src, {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (res.status === 401) {
          const refreshed = await refreshAccessToken();
          token = refreshed?.accessToken;
          if (token) {
            res = await fetch(src, {
              credentials: 'include',
              headers: { Authorization: `Bearer ${token}` },
            });
          }
        }

        if (!res.ok) {
          throw new Error('Image load failed');
        }

        const blob = await res.blob();
        createdUrl = URL.createObjectURL(blob);
        if (active) {
          setObjectUrl(createdUrl);
        } else {
          URL.revokeObjectURL(createdUrl);
        }
      } catch {
        if (active) setFailed(true);
      }
    }

    if (src) {
      load();
    }

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div className={className} style={{ display: 'grid', placeItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        Preview unavailable
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div className={className} style={{ display: 'grid', placeItems: 'center', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        Loading...
      </div>
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
