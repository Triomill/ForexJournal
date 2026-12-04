import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/base.css';
import './styles/textures.css';
import './styles/shell.css';
import './styles/components.css';
import './styles/modals.css';
import './styles/calendar.css';
import './styles/modules.css';
import './styles/pages.css';
import './styles/settings.css';
import './styles/landing.css';
import './styles/overrides.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
