/**
 * mediaUrl.js — Bulletproof media asset URL resolver & Instagram-style Media Helpers
 *
 * Handles:
 * - Full URLs: https://... / http://... / blob: / data:
 * - Relative paths: "/uploads/posts/...", "uploads/posts/..."
 * - Duplicate slashes: "/uploads//uploads/posts/..." -> "/uploads/posts/..."
 * - Detects Video formats: mp4, webm, mov, ogg
 * - Curated fallback images by animal species (dogs, cats, cows, birds, general rescue)
 * - Safe extraction of visual media (photos & videos) vs clinical bills
 */

export const resolveMediaUrl = (url) => {
  if (!url) return '';
  if (typeof url === 'object') {
    url = url.url || url.src || url.uri || url.path || '';
  }
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // Return external/data URLs as-is
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }

  // Collapse consecutive slashes e.g. "//uploads" -> "/uploads"
  let clean = trimmed.replace(/\/+/g, '/');

  // Ensure leading slash
  if (!clean.startsWith('/')) {
    clean = `/${clean}`;
  }

  // Remove duplicate leading /uploads/uploads/ if present
  clean = clean.replace(/^\/uploads\/uploads\//, '/uploads/');

  // If path already starts with /uploads/, return it
  if (clean.startsWith('/uploads/')) {
    return clean;
  }

  // Otherwise prepend /uploads
  return `/uploads${clean}`;
};

/**
 * Checks if a media item is a video based on extension or explicit type
 */
export const isVideoUrl = (url, type = '') => {
  if (type && typeof type === 'string' && type.toLowerCase().includes('video')) {
    return true;
  }
  if (!url || typeof url !== 'string') return false;
  return /\.(mp4|webm|ogg|mov|m4v)($|\?)/i.test(url);
};

/**
 * High-quality, reliable fallback animal images by species so posts never show broken images
 */
export const getAnimalFallbackImage = (animalType = 'none', index = 0) => {
  const type = String(animalType || '').toLowerCase();

  const dogImages = [
    'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=900&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1543466835-00a7907e9de1?w=900&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=900&auto=format&fit=crop&q=80',
  ];
  const catImages = [
    'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=900&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1573865526739-10659fec78a5?w=900&auto=format&fit=crop&q=80',
  ];
  const cowImages = [
    'https://images.unsplash.com/photo-1570042225831-d98fa7577f1e?w=900&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1546445317-29f4545e9d53?w=900&auto=format&fit=crop&q=80',
  ];
  const birdImages = [
    'https://images.unsplash.com/photo-1522926193341-e9ffd686c60f?w=900&auto=format&fit=crop&q=80',
  ];
  const generalImages = [
    'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=900&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1535268647677-300dbf3d78d1?w=900&auto=format&fit=crop&q=80',
    'https://images.unsplash.com/photo-1450778869180-41d0601e046e?w=900&auto=format&fit=crop&q=80',
  ];

  let list = generalImages;
  if (type.includes('dog') || type.includes('pup')) list = dogImages;
  else if (type.includes('cat') || type.includes('kitten')) list = catImages;
  else if (type.includes('cow') || type.includes('cattle') || type.includes('calf')) list = cowImages;
  else if (type.includes('bird')) list = birdImages;

  return list[Math.abs(index) % list.length];
};

/**
 * Resolves the primary visual thumbnail for an emergency rescue request.
 * Strictly prioritizes real uploaded user media, returning fallback only if no media exists.
 */
export const getRescueThumbnail = (rescue, index = 0) => {
  if (!rescue) return getAnimalFallbackImage('none', index);

  let urls = rescue.media_urls;
  if (typeof urls === 'string') {
    try {
      urls = JSON.parse(urls);
    } catch {
      if (urls.trim().startsWith('/uploads') || urls.trim().startsWith('http')) {
        urls = [urls.trim()];
      }
    }
  }

  if (Array.isArray(urls) && urls.length > 0) {
    for (const item of urls) {
      const raw = typeof item === 'string' ? item : item?.url || item?.src || item?.uri;
      if (raw && typeof raw === 'string' && raw.trim()) {
        const resolved = resolveMediaUrl(raw);
        if (resolved) return resolved;
      }
    }
  }

  const direct = rescue.image_url || rescue.photo || rescue.media || rescue.file_url;
  if (direct && typeof direct === 'string' && direct.trim()) {
    const resolved = resolveMediaUrl(direct);
    if (resolved) return resolved;
  }

  return getAnimalFallbackImage(rescue.animal_type, index);
};

/**
 * Extracts visual media items (photos & videos) from post data, strictly excluding bills
 */
export const extractMediaItems = (post) => {
  if (!post) return [];
  let list = [];

  if (Array.isArray(post.media_urls)) {
    list = post.media_urls;
  } else if (typeof post.media_urls === 'string') {
    try {
      const parsed = JSON.parse(post.media_urls);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      if (post.media_urls.trim()) list = [post.media_urls];
    }
  }

  // Filter out bills, map remaining items to { url, rawUrl, type }
  const visualItems = list
    .filter((item) => {
      const type = typeof item === 'object' ? item?.type : '';
      return type !== 'bill';
    })
    .map((item) => {
      const rawUrl = typeof item === 'string' ? item : item?.url || '';
      const itemType = typeof item === 'object' ? item?.type : '';
      const isVideo = isVideoUrl(rawUrl, itemType);
      return {
        url: resolveMediaUrl(rawUrl),
        rawUrl,
        type: isVideo ? 'video' : 'photo',
      };
    })
    .filter((m) => Boolean(m.url));

  return visualItems;
};

/**
 * Extracts clinical bills / invoices from post data
 */
export const extractBillItems = (post) => {
  if (!post) return [];
  const bills = [];

  // 1. From post.bills or post.bill_urls
  const rawBillsSource = post.bills ?? post.bill_urls;
  if (Array.isArray(rawBillsSource)) {
    bills.push(...rawBillsSource);
  } else if (typeof rawBillsSource === 'string') {
    try {
      const parsed = JSON.parse(rawBillsSource);
      if (Array.isArray(parsed)) bills.push(...parsed);
    } catch {
      if (rawBillsSource.trim()) bills.push(rawBillsSource);
    }
  }

  // 2. From post.media_urls with type === 'bill'
  let mediaList = [];
  if (Array.isArray(post.media_urls)) {
    mediaList = post.media_urls;
  } else if (typeof post.media_urls === 'string') {
    try {
      const parsed = JSON.parse(post.media_urls);
      if (Array.isArray(parsed)) mediaList = parsed;
    } catch {}
  }

  const mediaBills = mediaList.filter((m) => typeof m === 'object' && m?.type === 'bill');
  for (const mb of mediaBills) {
    if (!bills.some((b) => (typeof b === 'object' ? b?.url === mb.url : b === mb.url))) {
      bills.push(mb);
    }
  }

  return bills
    .map((b, idx) => {
      const rawUrl = typeof b === 'string' ? b : b?.url || '';
      return {
        id: idx + 1,
        name: typeof b === 'object' && b?.name ? b.name : `Invoice #${idx + 1}`,
        url: resolveMediaUrl(rawUrl),
        rawUrl,
      };
    })
    .filter((b) => Boolean(b.url));
};

/**
 * Extracts and normalizes the FIFO tagged donor list for posts with clinical/rescue expenses
 * Returns: Array of { id, userId, name, amount, isReserve }
 */
export const extractTaggedDonors = (post) => {
  if (!post) return [];
  const raw = post.tagged_donors || post.taggedDonors || post.donor_contributions || post.donors;
  let list = [];

  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }

  // If tagged_donors wasn't directly in the post object, but my_contribution_amount exists
  if (list.length === 0 && Number(post.expense_amount || 0) > 0) {
    if (post.my_contribution_amount && Number(post.my_contribution_amount) > 0) {
      list.push({
        user_id: post.my_user_id || 'you',
        name: 'You (Hero Supporter)',
        amount_used: Number(post.my_contribution_amount),
      });
    }
  }

  return list
    .map((d, index) => {
      const name = d.name || d.user_name || d.donor_name || 'Anonymous Hero';
      const userId = d.user_id || d.userId || d.id || null;
      const amount = Number(d.amount_used ?? d.amount ?? d.contributed_amount ?? 0);
      const isReserve = !userId || name.toLowerCase().includes('reserve');
      return {
        id: userId || `donor-${index}`,
        userId,
        name,
        amount,
        isReserve,
        role: d.role || d.user_role || null,
        avatar: d.avatar || d.profile_picture || null,
      };
    })
    .filter((d) => d.amount > 0);
};

export default resolveMediaUrl;
