import {NativeModules, PermissionsAndroid, Platform} from 'react-native';

const N = NativeModules.Loca;

export const Loca = {
  // models
  modelStatus: (): Promise<string> => N.modelStatus(),
  downloadModel: (id: string): Promise<string> => N.downloadModel(id),
  deleteModel: (id: string): Promise<boolean> => N.deleteModel(id),

  // cactus
  needleExtract: (text: string): Promise<string> => N.needleExtract(text),
  mirageAnalyze: (path: string, options = '', language = ''): Promise<string> =>
    N.mirageAnalyze(path, options, language),
  transcribeWav: (path: string, language = 'id'): Promise<string> => N.transcribeWav(path, language),
  normalizeNeedle: (raw: string, text = ''): Promise<string> => N.normalizeNeedle(raw, text),
  normalizeMirage: (raw: string): Promise<string> => N.normalizeMirage(raw),
  normalizeWhistle: (raw: string): Promise<string> => N.normalizeWhistle(raw),

  // voice
  startVoiceCapture: (): Promise<boolean> => N.startVoiceCapture(),
  stopVoiceCapture: (): Promise<string> => N.stopVoiceCapture(),

  // db
  listTransactions: (): Promise<string> => N.listTransactions(),
  listPendingTransactions: (): Promise<string> => N.listPendingTransactions(),
  approveTransaction: (id: number): Promise<boolean> => N.approveTransaction(id),
  denyTransaction: (id: number): Promise<boolean> => N.denyTransaction(id),
  getApprovalSettings: (): Promise<string> => N.getApprovalSettings(),
  setApprovalSettings: (json: string): Promise<boolean> => N.setApprovalSettings(json),
  getTransaction: (id: number): Promise<string> => N.getTransaction(id),
  addTransaction: (json: string): Promise<number> => N.addTransaction(json),
  updateTransaction: (id: number, json: string): Promise<boolean> => N.updateTransaction(id, json),
  deleteTransaction: (id: number): Promise<boolean> => N.deleteTransaction(id),
  deleteTransactions: (ids: number[]): Promise<number> => N.deleteTransactions(JSON.stringify(ids)),
  listCategories: (): Promise<string> => N.listCategories(),
  addCategory: (json: string): Promise<number> => N.addCategory(json),
  updateCategory: (id: number, json: string): Promise<boolean> => N.updateCategory(id, json),
  deleteCategory: (id: number): Promise<boolean> => N.deleteCategory(id),
  deleteCategories: (ids: number[]): Promise<number> => N.deleteCategories(JSON.stringify(ids)),

  // media
  takePhoto: (): Promise<string> => N.takePhoto(),
  pickImage: (): Promise<string> => N.pickImage(),
  getPendingShare: (): Promise<string | null> => N.getPendingShare(),
  getPendingDebugVoice: (): Promise<string | null> => N.getPendingDebugVoice(),
  getPendingDebugNotify: (): Promise<string | null> => N.getPendingDebugNotify(),
  getPendingPickerImage: (): Promise<string | null> => N.getPendingPickerImage(),
  consumePickerUnlock: (): Promise<boolean> => N.consumePickerUnlock(),

  // notifications
  notificationAccessGranted: (): Promise<boolean> => N.notificationAccessGranted(),
  openNotificationSettings: (): Promise<boolean> => N.openNotificationSettings(),
  simulateNotification: (title: string, text: string): Promise<string> =>
    N.simulateNotification(title, text),
  simulateNotificationFrom: (pkg: string, title: string, text: string): Promise<string> =>
    N.simulateNotificationFrom(pkg, title, text),
  getPendingNotifications: (): Promise<string> => N.getPendingNotifications(),

  // security
  hasPin: (): Promise<boolean> => N.hasPin(),
  setPin: (pin: string): Promise<boolean> => N.setPin(pin),
  verifyPin: (pin: string): Promise<boolean> => N.verifyPin(pin),
  clearPin: (): Promise<boolean> => N.clearPin(),
  isBiometricEnabled: (): Promise<boolean> => N.isBiometricEnabled(),
  setBiometricEnabled: (enabled: boolean): Promise<boolean> => N.setBiometricEnabled(enabled),
  biometricAvailable: (): Promise<boolean> => N.biometricAvailable(),
  authenticateBiometric: (): Promise<boolean> => N.authenticateBiometric(),
};

export async function ensureMicPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const perm = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  const already = await PermissionsAndroid.check(perm);
  if (already) return true;
  const res = await PermissionsAndroid.request(perm, {
    title: 'Izin mikrofon',
    message: 'Loca membutuhkan mikrofon untuk mencatat transaksi dengan suara. Audio diproses 100% di perangkat.',
    buttonPositive: 'Izinkan',
    buttonNegative: 'Batal',
  });
  return res === PermissionsAndroid.RESULTS.GRANTED;
}
