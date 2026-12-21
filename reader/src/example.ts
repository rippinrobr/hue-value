/** Dabs of paint on a gray palette, for trying the reader without a photo. */
export function exampleCanvas() {
	const canvas = document.createElement('canvas');
	canvas.width = 720;
	canvas.height = 480;
	const g = canvas.getContext('2d') as CanvasRenderingContext2D;
	g.fillStyle = '#77787a';
	g.fillRect(0, 0, 720, 480);
	const dabs = ['#8c1420', '#c4532a', '#d9a520', '#5d7a35', '#2c6d78', '#27408a'].concat([
		'#5d2c26',
		'#b98a6c',
		'#e6d3b4',
		'#8f9a86',
		'#4d5a68',
		'#2b2a2e'
	]);
	dabs.forEach((color, i) => {
		const x = 80 + (i % 6) * 112;
		const y = 150 + Math.floor(i / 6) * 180;
		g.save();
		g.translate(x, y);
		g.rotate(((i * 47) % 40) / 100 - 0.2);
		g.shadowColor = 'rgb(0 0 0 / 0.35)';
		g.shadowBlur = 8;
		g.shadowOffsetY = 4;
		g.fillStyle = color;
		g.beginPath();
		g.ellipse(0, 0, 44, 60 + ((i * 13) % 12), 0, 0, Math.PI * 2);
		g.fill();
		g.restore();
	});
	return canvas;
}
