export const formatKsh = (amount) => {
  if (amount === null || amount === undefined) return 'KSh 0';
  return `KSh ${Number(amount).toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
};

export const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString('en-KE', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
};

export const formatDateTime = (dateStr) => {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleString('en-KE', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
};

export const formatTime = (dateStr) => {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleTimeString('en-KE', {
    hour: '2-digit', minute: '2-digit'
  });
};

export const isExpired = (dateStr) => {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
};

export const isExpiringSoon = (dateStr, days = 90) => {
  if (!dateStr) return false;
  const expiry = new Date(dateStr);
  const threshold = new Date(Date.now() + days * 24 * 3600000);
  return expiry > new Date() && expiry < threshold;
};

export const isLowStock = (quantity, minStock = 10) => quantity <= minStock;

export const generateReceiptNumber = () => {
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `KP${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
};

export const getInitials = (name) => {
  if (!name) return '??';
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
};

export const avatarColors = [
  '#00d68f', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16'
];

export const getAvatarColor = (name) => {
  if (!name) return avatarColors[0];
  const idx = name.charCodeAt(0) % avatarColors.length;
  return avatarColors[idx];
};

export const daysUntilExpiry = (dateStr) => {
  if (!dateStr) return null;
  const diff = new Date(dateStr) - new Date();
  return Math.ceil(diff / (1000 * 3600 * 24));
};

export const getCategoryColor = (category) => {
  const colors = {
    'Antibiotics': '#ef4444',
    'Analgesics': '#3b82f6',
    'Antihistamines': '#8b5cf6',
    'Gastro': '#f59e0b',
    'Diabetes': '#00d68f',
    'Vitamins': '#06b6d4',
    'Cardiovascular': '#ec4899',
    'NSAIDs': '#f97316',
    'Antifungals': '#84cc16',
    'Anthelmintics': '#a855f7',
    'Dermatology': '#14b8a6',
    'IV Fluids': '#6366f1',
    'Rehydration': '#22c55e',
  };
  return colors[category] || '#94a3b8';
};
