import * as THREE from 'three';

export function evacuationSign(checkpoint, random) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (checkpoint) {
    ctx.fillStyle = '#b9ab80';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#443f37';
    for (let x = -30; x < 512; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 23, 0);
      ctx.lineTo(x + 8, 22);
      ctx.lineTo(x - 15, 22);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.font = 'bold 39px Arial';
    ctx.fillText('ПУНКТ ЭВАКУАЦИИ', 256, 76);
    ctx.save();
    ctx.translate(258, 134);
    ctx.rotate(-.045);
    ctx.strokeStyle = ctx.fillStyle = '#78372d';
    ctx.lineWidth = 5;
    ctx.strokeRect(-162, -38, 324, 66);
    ctx.font = 'bold 57px Arial';
    ctx.fillText('ЗАКРЫТ', 0, 15);
    ctx.restore();
  } else {
    ctx.translate(8, 10);
    ctx.rotate(-.018);
    ctx.font = 'italic bold 65px Arial';
    ctx.fillStyle = '#cfba93';
    ctx.fillText('УШЛИ', 8, 70);
    ctx.fillText('НА СЕВЕР', 36, 146);
    ctx.strokeStyle = '#ad7561';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(282, 59);
    ctx.lineTo(412, 52);
    ctx.lineTo(389, 35);
    ctx.moveTo(413, 52);
    ctx.lineTo(383, 75);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2300; i++) {
    ctx.fillStyle = `rgba(0,0,0,${.2 + random() * .64})`;
    ctx.fillRect(random() * 512, random() * 192, 1 + random() ** 3 * 9, 1 + random() * 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map, alphaTest: .35 });
}
