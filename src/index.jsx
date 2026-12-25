import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';
import { loadSettings, applySettings } from './utils/settings';

// Apply the saved theme, custom color and brightness before the first render
// so the app never flashes the default colors on launch.
applySettings(loadSettings());

const container = document.getElementById('root');
const root = createRoot(container);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);