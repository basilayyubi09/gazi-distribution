import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['gazi-logo.jpg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'GAZI WELLNESS PVT LTD — Distribution Command Center',
        short_name: 'Gazi Wellness',
        description: 'All-India 3D Territory, Distributor & Renewal Management System for GAZI WELLNESS PVT LTD',
        start_url: './',
        scope: './',
        theme_color: '#059669',
        background_color: '#06110e',
        display: 'standalone',
        icons: [
          {
            src: './icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: './icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024
      }
    })
  ]
});
