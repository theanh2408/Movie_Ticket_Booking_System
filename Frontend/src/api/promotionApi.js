import axiosClient from '../services/axiosClient';

const promotionApi = {
  /**
   * Danh sách chương trình khuyến mãi công khai cho Customer (chỉ đọc)
   * @param {{ keyword?: string, status?: 'all' | 'ongoing' | 'upcoming' | 'ended', page?: number, pageSize?: number }} params
   */
  getPublicPromotions: (params = {}) => {
    const query = {};
    if (params.keyword && params.keyword.trim()) {
      query.keyword = params.keyword.trim();
    }
    if (params.status && params.status !== 'all') {
      query.status = params.status;
    }
    if (params.page) {
      query.page = params.page;
    }
    if (params.pageSize) {
      query.pageSize = params.pageSize;
    }
    return axiosClient.get('/public/promotions', { params: query });
  },

  /**
   * Chi tiết một chương trình khuyến mãi công khai theo ID
   * @param {number | string} id
   */
  getPublicPromotionDetail: (id) => {
    return axiosClient.get(`/public/promotions/${id}`);
  },
};

export default promotionApi;
