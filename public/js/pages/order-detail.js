const { createApp, ref, onMounted } = Vue;

createApp({
  setup() {
    if (!Auth.requireAuth()) return {};

    const el = document.getElementById('app');
    const orderId = el.dataset.orderId;
    const notice = ref('');

    const order = ref(null);
    const loading = ref(true);
    const paying = ref(false);

    const statusMap = {
      pending: { label: '待付款', cls: 'bg-apricot/20 text-apricot' },
      paid: { label: '已付款', cls: 'bg-sage/20 text-sage' },
      failed: { label: '付款失敗', cls: 'bg-red-100 text-red-600' },
    };

    async function pay() {
      if (paying.value) return;
      paying.value = true;
      try {
        if (!order.value.payment_started) {
          await startPayment(orderId);
          return;
        }
        notice.value = '正在向綠界確認付款…';
        const result = await apiFetch('/api/orders/' + orderId + '/payment/verify', { method: 'POST' });
        Object.assign(order.value, result.data);
        notice.value = result.data.status === 'pending' ? '付款確認中，請於 10 分鐘後再查詢。' : '';
      } catch (err) {
        notice.value = err.data?.message || '連線失敗，請重新整理訂單。';
      } finally {
        paying.value = false;
      }
    }

    onMounted(async function () {
      try {
        const res = await apiFetch('/api/orders/' + orderId);
        order.value = res.data;
        if (res.data.status === 'pending' && res.data.payment_started &&
            new URLSearchParams(location.search).get('verify') === '1') {
          history.replaceState(null, '', location.pathname);
          await pay();
        }
      } catch (e) {
        Notification.show('載入訂單失敗', 'error');
      } finally {
        loading.value = false;
      }
    });

    return { order, loading, paying, notice, statusMap, pay };
  }
}).mount('#app');
