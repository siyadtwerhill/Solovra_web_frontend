import apiService from '../../services/api';

export const attendanceApi = {
  me: (token) => apiService.getMyAttendance(token),
  history: (token, params) => apiService.getAttendanceHistory(token, params),
  validate: (token, qrToken) => apiService.validateAttendanceQr(token, qrToken),
  record: (token, payload) => apiService.recordAttendance(token, payload),
};

export const qrAdminApi = {
  branches: async (token) => {
    const response = await apiService.getAttendanceQrBranches(token);
    return Array.isArray(response) ? response : response.branches ?? response.data?.branches ?? [];
  },
  settings: (token) => apiService.getAttendanceQrSettings(token),
  updateSettings: (token, settings) => apiService.updateAttendanceQrSettings(token, settings),
  display: (token, branchId) => apiService.getAttendanceQrDisplay(token, branchId),
  revoke: (token, branchId) => apiService.revokeAttendanceQr(token, branchId),
};
