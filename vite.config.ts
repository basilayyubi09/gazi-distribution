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
      includeAssets: ['gazi-logo.jpg'],
      manifest: {
        name: 'GAZI WELLNESS PVT LTD — Distribution Command Center',
        short_name: 'Gazi Wellness',
        description: 'All-India 3D Territory, Distributor & Renewal Management System for GAZI WELLNESS PVT LTD',
        theme_color: '#059669',
        background_color: '#06110e',
        display: 'standalone',
        icons: [
          {
            src: './gazi-logo.jpg',
            sizes: '512x512',
            type: 'image/jpeg',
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
