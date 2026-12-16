const DEVICE_ID_STORAGE_KEY = "kasbulan_device_id";
const DEVICE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let fallbackDeviceId: string | null = null;

export function getDeviceId() {
  try {
    const saved = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (saved && DEVICE_ID_PATTERN.test(saved)) return saved;

    const id = window.crypto.randomUUID();
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
    return id;
  } catch (error) {
    console.error("Gagal menyimpan ID perangkat", error);
  }

  if (fallbackDeviceId) return fallbackDeviceId;

  try {
    const saved = window.sessionStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (saved && DEVICE_ID_PATTERN.test(saved)) {
      fallbackDeviceId = saved;
      return saved;
    }

    fallbackDeviceId = window.crypto.randomUUID();
    window.sessionStorage.setItem(DEVICE_ID_STORAGE_KEY, fallbackDeviceId);
  } catch (error) {
    console.error("Gagal menyimpan ID perangkat untuk sesi ini", error);
    fallbackDeviceId = window.crypto.randomUUID();
  }
  return fallbackDeviceId;
}
