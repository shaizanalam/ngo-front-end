/**
 * api.js — RescuePulse Complete API Layer
 * Maps every single backend controller + route exactly to the /v1/... prefix.
 *
 * Route Groups:
 *   authAPI    → /v1/users  (auth actions: login, register, otp, tokens)
 *   userAPI    → /v1/users  (profile, password, donations, admin moderation)
 *   postAPI    → /v1/posts
 *   commentAPI → /v1/comments
 *   rescueAPI   → /v1/rescue
 *   donationAPI → /v1/donations
 *   volunteerAPI→ /v1/volunteers
 */
import api from '@/config/axiosInstance'

// ─── Utilities ────────────────────────────────────────────────────────────────
export const removeUndefined = (obj) =>
  Object.fromEntries(
    Object.entries(obj || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
  )

export const paginationParams = (p = {}) =>
  removeUndefined({
    page: p.page,
    limit: p.limit,
    lat: p.lat,
    lng: p.lng,
    lon: p.lon,
    radius: p.radius,
    timeframe: p.timeframe,
    status: p.status,
    search: p.search,
  })

// ═══════════════════════════════════════════════════════════════════════════════
// AUTH APIS  — POST /v1/users/(login|register|verify-otp|resend-otp|refresh|logout)
// ═══════════════════════════════════════════════════════════════════════════════
export const authAPI = {
  /** POST /v1/users/login — accepts (identifier, password) OR ({ identifier, password }) */
  login: (identifierOrData, maybePassword) => {
    let identifier, password;
    if (identifierOrData && typeof identifierOrData === 'object') {
      identifier = identifierOrData.identifier || identifierOrData.email || identifierOrData.phone;
      password = identifierOrData.password;
    } else {
      identifier = identifierOrData;
      password = maybePassword;
    }
    return api.post('/v1/users/login', {
      identifier: typeof identifier === 'string' ? identifier.trim() : identifier,
      password,
    });
  },

  /** POST /v1/users/login-otp/request — body: { email } */
  requestLoginOTP: (emailOrData) => {
    const email = (typeof emailOrData === 'object' && emailOrData !== null) ? emailOrData.email : emailOrData;
    return api.post('/v1/users/login-otp/request', {
      email: String(email || '').trim().toLowerCase(),
    });
  },

  /** POST /v1/users/login-otp/verify — accepts (email, otp) OR ({ email, otp }) */
  verifyLoginOTP: (emailOrData, maybeOtp) => {
    let email, otp;
    if (emailOrData && typeof emailOrData === 'object') {
      email = emailOrData.email;
      otp = emailOrData.otp;
    } else {
      email = emailOrData;
      otp = maybeOtp;
    }
    return api.post('/v1/users/login-otp/verify', {
      email: String(email || '').trim().toLowerCase(),
      otp: String(otp || '').trim(),
    });
  },

  /** POST /v1/users/register — body: { name, phone, password, email?, latitude?, longitude? } */
  register: (data) =>
    api.post('/v1/users/register', removeUndefined({
      name: data.name?.trim(),
      phone: data.phone?.trim(),
      password: data.password,
      email: data.email?.trim()?.toLowerCase(),
      latitude: data.latitude,
      longitude: data.longitude,
    })),

  /** POST /v1/users/verify-otp — accepts (userId, otp) OR ({ userId, otp }) */
  verifyOTP: (userIdOrData, maybeOtp) => {
    let userId, otp;
    if (userIdOrData && typeof userIdOrData === 'object') {
      userId = userIdOrData.userId || userIdOrData.id;
      otp = userIdOrData.otp;
    } else {
      userId = userIdOrData;
      otp = maybeOtp;
    }
    return api.post('/v1/users/verify-otp', {
      userId,
      otp: String(otp || '').trim(),
    });
  },

  /** POST /v1/users/resend-otp — accepts email string OR { email } */
  resendOTP: (emailOrData) => {
    const email = (typeof emailOrData === 'object' && emailOrData !== null) ? emailOrData.email : emailOrData;
    return api.post('/v1/users/resend-otp', { email: String(email || '').trim().toLowerCase() });
  },

  /** POST /v1/users/refresh — body: { refreshToken } */
  refreshToken: (refreshToken) =>
    api.post('/v1/users/refresh', { refreshToken }),

  /** POST /v1/users/logout — requires auth */
  logout: () => api.post('/v1/users/logout'),

  /** POST /v1/users/forgot-password — accepts email string OR { email } */
  forgotPassword: (emailOrData) => {
    const email = (typeof emailOrData === 'object' && emailOrData !== null) ? emailOrData.email : emailOrData;
    return api.post('/v1/users/forgot-password', { email: String(email || '').trim().toLowerCase() });
  },

  /** POST /v1/users/reset-password — accepts { token, newPassword, userId?, email? } */
  resetPassword: (tokenOrData, maybePassword, maybeUserId, maybeEmail) => {
    let payload = {};
    if (tokenOrData && typeof tokenOrData === 'object') {
      payload = {
        token: tokenOrData.token,
        newPassword: tokenOrData.newPassword || tokenOrData.password,
        userId: tokenOrData.userId || tokenOrData.uid,
        email: tokenOrData.email ? String(tokenOrData.email).trim().toLowerCase() : undefined,
      };
    } else {
      payload = {
        token: tokenOrData,
        newPassword: maybePassword,
        userId: maybeUserId,
        email: maybeEmail ? String(maybeEmail).trim().toLowerCase() : undefined,
      };
    }
    return api.post('/v1/users/reset-password', removeUndefined(payload));
  },
}

// ═══════════════════════════════════════════════════════════════════════════════
// USER / PROFILE APIS
// ═══════════════════════════════════════════════════════════════════════════════
export const userAPI = {
  /** GET /v1/users/profile or /v1/users/profile/:userId */
  getProfile: (userId) => {
    if (!userId) return api.get('/v1/users/profile');
    // Try ?userId query first, with fallback to path param /:userId
    return api.get('/v1/users/profile', { params: { userId } }).catch((err) => {
      if (err.response?.status === 404 || err.response?.status === 400) {
        return api.get(`/v1/users/profile/${userId}`);
      }
      throw err;
    });
  },

  /** GET public profile by ID — Fastify route: GET /v1/users/:id */
  getPublicProfile: (userId) => {
    return api.get(`/v1/users/${userId}`);
  },

  /** PUT /v1/users/update-profile — body: { name?, phone?, latitude?, longitude? } */
  updateProfile: (data) =>
    api.put('/v1/users/update-profile', removeUndefined({
      name: data.name?.trim(),
      phone: data.phone?.trim(),
      latitude: data.latitude,
      longitude: data.longitude,
    })),

  /** POST /v1/users/upload-profile-picture — multipart: file */
  uploadProfilePicture: (formData) =>
    api.post('/v1/users/upload-profile-picture', formData),

  /** PUT /v1/users/change-password — accepts (oldPassword, newPassword) OR ({ oldPassword, newPassword }) */
  changePassword: (oldOrData, maybeNew) => {
    let oldPassword, newPassword;
    if (oldOrData && typeof oldOrData === 'object') {
      oldPassword = oldOrData.oldPassword || oldOrData.old_password;
      newPassword = oldOrData.newPassword || oldOrData.new_password;
    } else {
      oldPassword = oldOrData;
      newPassword = maybeNew;
    }
    return api.put('/v1/users/change-password', { oldPassword, newPassword });
  },

  /** PATCH /v1/users/update-monthly-pledge — accepts (is_monthly_donor, monthly_pledge_amount) OR ({ is_monthly_donor, monthly_pledge_amount }) */
  updateMonthlyPledge: (isDonorOrData, maybeAmount) => {
    let is_monthly_donor, monthly_pledge_amount;
    if (isDonorOrData && typeof isDonorOrData === 'object') {
      is_monthly_donor = isDonorOrData.is_monthly_donor;
      monthly_pledge_amount = isDonorOrData.monthly_pledge_amount;
    } else {
      is_monthly_donor = isDonorOrData;
      monthly_pledge_amount = maybeAmount;
    }
    return api.patch('/v1/users/update-monthly-pledge', {
      is_monthly_donor: Boolean(is_monthly_donor),
      monthly_pledge_amount: Number(monthly_pledge_amount || 0),
    });
  },

  /** GET /v1/users/my-donations — query: { page, limit } */
  getMyDonations: (params = {}) =>
    api.get('/v1/users/my-donations', { params: paginationParams(params) }),

  /** GET /v1/users/notifications — authenticated user's persisted notifications */
  getNotifications: () => api.get('/v1/users/notifications'),

  /** PATCH /v1/users/notifications/read — mark all notifications read */
  markNotificationsRead: () => api.patch('/v1/users/notifications/read'),

  /** DELETE /v1/users/notifications — clear persisted notifications */
  clearNotifications: () => api.delete('/v1/users/notifications'),

  /** POST /v1/users/delete-account — body: { password } */
  deleteAccount: (password) => api.post('/v1/users/delete-account', { password }),

  /** PATCH /v1/users/block/:userId — ADMIN only */
  blockUser: (userId) => api.patch(`/v1/users/block/${userId}`),

  /** PATCH /v1/users/unblock/:userId — ADMIN only */
  unblockUser: (userId) => api.patch(`/v1/users/unblock/${userId}`),
}

// ═══════════════════════════════════════════════════════════════════════════════
// POST APIs  — /v1/posts/...
// ═══════════════════════════════════════════════════════════════════════════════
export const postAPI = {
  /** GET /v1/posts/feed/:animalType — query: { lat, lng, page, limit } */
  getFeed: (animalType = 'none', params = {}) =>
    api.get(`/v1/posts/feed/${animalType}`, { params: paginationParams(params) }),

  /** GET /v1/posts/my-contributions — query: { page, limit } */
  getMyContributions: (params = {}) =>
    api.get('/v1/posts/my-contributions', { params: paginationParams(params) }),

  /** POST /v1/posts/create-expense — multipart: title, content, animal_type, expense_amount, photos, bills */
  createExpensePost: (formData) =>
    api.post('/v1/posts/create-expense', formData),

  /** PUT /v1/posts/update/:postId — multipart (admin only) */
  updatePost: (postId, formData) =>
    api.put(`/v1/posts/update/${postId}`, formData),

  /** DELETE /v1/posts/delete/:postId — admin only */
  deletePost: (postId) => api.delete(`/v1/posts/delete/${postId}`),

  /** POST /v1/posts/like/:postId — toggle like */
  toggleLike: (postId) => api.post(`/v1/posts/like/${postId}`),
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMMENT APIs — /v1/comments/...
// ═══════════════════════════════════════════════════════════════════════════════
export const commentAPI = {
  /** GET /v1/comments/all/:entityType/:entityId — entityType: 'post' | 'request' */
  getAll: (entityType, entityId) =>
    api.get(`/v1/comments/all/${entityType}/${entityId}`),

  /** POST /v1/comments/add — body: { entityType, entityId, content } */
  add: (entityType, entityId, content) =>
    api.post('/v1/comments/add', { entityType, entityId, content }),

  /** PUT /v1/comments/edit/:commentId — body: { content } */
  edit: (commentId, content) =>
    api.put(`/v1/comments/edit/${commentId}`, { content }),

  /** DELETE /v1/comments/delete/:commentId */
  delete: (commentId) => api.delete(`/v1/comments/delete/${commentId}`),

  /** POST /v1/comments/reply/:commentId — body: { content } */
  reply: (parentCommentId, content) =>
    api.post(`/v1/comments/reply/${parentCommentId}`, { content }),
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESCUE / SOS APIs — /v1/rescue/...
// ═══════════════════════════════════════════════════════════════════════════════
export const rescueAPI = {
  /** POST /v1/rescue/raise — multipart: title, description, animal_type, urgency_level, latitude, longitude, area_name, contact_number, files */
  raise: (formData) => api.post('/v1/rescue/raise', formData),

  /** POST /v1/rescue/:requestId/accept — body: { requestId } */
  accept: (requestId) =>
    api.post(`/v1/rescue/${requestId}/accept`, { requestId }),

  /** POST /v1/rescue/resolve/:requestId — multipart: requestId, total_expense?, custom_message, remarks, show_in_raiser_rescues?, bills */
  resolve: (requestId, formData) =>
    api.post(`/v1/rescue/resolve/${requestId}`, formData),

  /** GET /v1/rescue/my-raised — authenticated user's raised rescue cases (respecting Admin visibility) */
  getMyRaised: () => api.get('/v1/rescue/my-raised'),

  /** GET /v1/rescue/my-resolved — resolved rescue cases raised by user or funded by user's donations */
  getMyResolved: () => api.get('/v1/rescue/my-resolved'),

  /** GET /v1/rescue/admin/resolved — ADMIN only, all settled rescues with expenses, donors & visibility */
  getAdminResolved: () => api.get('/v1/rescue/admin/resolved'),

  /** PUT /v1/rescue/resolved/:requestId — ADMIN only, add extra expense, bills, recovery photos & update notes */
  updateResolved: (requestId, formData) =>
    api.put(`/v1/rescue/resolved/${requestId}`, formData),

  /** PATCH /v1/rescue/:requestId/user-visibility — ADMIN only, show/hide settled/resolved case from users */
  toggleRaiserVisibility: (requestId, showToUsers) =>
    api.patch(`/v1/rescue/${requestId}/user-visibility`, {
      show_to_users: Boolean(showToUsers),
      show_in_raiser_rescues: Boolean(showToUsers),
    }),

  /** GET /v1/rescue/nearby — query: { lat, lon, radius } */
  getNearby: (lat = 21.2514, lon = 81.6296, radius = 5000) =>
    api.get('/v1/rescue/nearby', { params: { lat, lon, radius: Math.min(radius, 5000) } }),

  /** GET /v1/rescue/nearby — alias with object params */
  getNearbyRequests: (params = {}) =>
    api.get('/v1/rescue/nearby', {
      params: {
        lat: params.lat ?? 21.2514,
        lon: params.lon ?? params.lng ?? 81.6296,
        radius: Math.min(params.radius ?? 5000, 5000),
      },
    }),
}

// ═══════════════════════════════════════════════════════════════════════════════
// DONATION APIs — /v1/donations/...
// ═══════════════════════════════════════════════════════════════════════════════
export const donationAPI = {
  /** POST /v1/donations/create-order — body: { amount, donation_type, requestId? } */
  createOrder: (amount, donation_type = 'occasional', requestId = undefined) =>
    api.post(
      '/v1/donations/create-order',
      removeUndefined({ amount, donation_type, requestId }),
      { headers: { 'x-skip-offline-queue': 'true' } }
    ),

  /** POST /v1/donations/verify — body: { razorpay_order_id, razorpay_payment_id, razorpay_signature } */
  verifyPayment: (razorpay_order_id, razorpay_payment_id, razorpay_signature) =>
    api.post(
      '/v1/donations/verify',
      { razorpay_order_id, razorpay_payment_id, razorpay_signature },
      { headers: { 'x-skip-offline-queue': 'true' } }
    ),

  /** GET /v1/donations/stats — public */
  getStats: () => api.get('/v1/donations/stats'),

  /** GET /v1/donations/expenses/monthly — public */
  getMonthlyExpenses: () => api.get('/v1/donations/expenses/monthly'),

  /** GET /v1/donations/leaderboard — query: { page, limit, timeframe } */
  getLeaderboard: (params = {}) =>
    api.get('/v1/donations/leaderboard', { params: paginationParams(params) }),

  /** GET /v1/donations/due-monthly — ADMIN only, query: { page, limit } */
  getDueMonthly: (params = {}) =>
    api.get('/v1/donations/due-monthly', { params: paginationParams(params) }),
}

// ═══════════════════════════════════════════════════════════════════════════════
// VOLUNTEER APPLICATION & VERIFICATION APIs — /v1/volunteers/...
// ═══════════════════════════════════════════════════════════════════════════════
export const volunteerAPI = {
  /** POST /v1/volunteers/register — public direct volunteer registration (starts with role = 'user') */
  register: (data) =>
    api.post('/v1/volunteers/register', removeUndefined({
      name: data.name?.trim(),
      email: data.email?.trim()?.toLowerCase(),
      phone: data.phone?.trim(),
      password: data.password,
      latitude: data.latitude,
      longitude: data.longitude,
    })),

  /** POST /v1/volunteers/apply — authenticated existing user applies for volunteer */
  apply: (data = {}) =>
    api.post('/v1/volunteers/apply', removeUndefined({
      phone: data.phone?.trim(),
    })),

  /** GET /v1/volunteers/admin/pending — ADMIN only, query: { page, limit } */
  getPending: (params = {}) =>
    api.get('/v1/volunteers/admin/pending', { params: paginationParams(params) }),

  /** PATCH /v1/volunteers/admin/:userId/verify — ADMIN only, body: { action: 'approve' | 'reject' } */
  verify: (userId, action) =>
    api.patch(`/v1/volunteers/admin/${userId}/verify`, { action }),
}

export default api
