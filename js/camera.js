export async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error('Abre el laboratorio en localhost o HTTPS para usar la cámara.');
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: 'user',
      width: { ideal: 960 },
      height: { ideal: 540 },
      frameRate: { ideal: 30 }
    }
  });
}
export function closeCamera(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}
