import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
	plugins: [
		svelte(),
		VitePWA({
			// A new version is fetched in the background and used from the next visit. Nothing
			// reloads an open page, which would lose its photo.
			registerType: 'autoUpdate',
			injectRegister: 'script-defer',
			manifest: {
				id: '/',
				name: 'Color reader',
				short_name: 'Color reader',
				description: 'Tap a photo to read the hue, value and chroma of any color in it.',
				start_url: '/',
				scope: '/',
				display: 'standalone',
				background_color: '#ffffff',
				theme_color: '#ffffff',
				icons: [
					{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
					{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
					{
						src: 'icons/icon-maskable-512.png',
						sizes: '512x512',
						type: 'image/png',
						purpose: 'maskable'
					}
				]
			},
			workbox: {
				globPatterns: ['**/*.{html,js,css,svg,png,woff2}'],
				// The text is all Latin, so these alphabets are never needed.
				globIgnores: ['**/*-{cyrillic,greek,vietnamese,cyrillic-ext,greek-ext}-*']
			}
		})
	],
	server: { fs: { allow: ['..'] } },
	test: { include: ['src/**/*.spec.ts'] }
});
