export interface ChapterCatalogItem {
  chapter: number;
  title: string;
  sections: string[];
}

export const CHAPTER_CATALOG: Record<number, ChapterCatalogItem> = {
  1: {
    chapter: 1,
    title: 'Tổng quan về thị trường vốn',
    sections: [
      '1.1. Khái niệm và các hình thái biểu hiện của thị trường vốn',
      '1.2. Vai trò của thị trường vốn đối với đầu tư và phát triển kinh tế',
      '1.3. Các chủ thể tham gia thị trường vốn',
      '1.4. Cơ chế quản lý và giám sát thị trường vốn',
    ],
  },
  2: {
    chapter: 2,
    title: 'Các công cụ đầu tư trên thị trường vốn',
    sections: [
      '2.1. Một số loại công cụ đầu tư chủ yếu trên thị trường vốn',
      '2.2. Rủi ro trong đầu tư vào các công cụ thị trường vốn',
    ],
  },
  3: {
    chapter: 3,
    title: 'Các lý thuyết thị trường vốn',
    sections: [
      '3.1. Lý thuyết danh mục đầu tư',
      '3.2. Lý thuyết thị trường vốn',
      '3.3. Mô hình định giá tài sản vốn (CAPM)',
      '3.4. Lý thuyết thị trường hiệu quả',
      '3.5. Một số lý thuyết khác',
    ],
  },
  4: {
    chapter: 4,
    title: 'Thị trường các công cụ phái sinh',
    sections: [
      '4.1. Quyền chọn (Options)',
      '4.2. Giao dịch tương lai (Futures)',
      '4.3. Hoán đổi (Swaps)',
      '4.4. Hợp đồng kỳ hạn (Forward)',
    ],
  },
  5: {
    chapter: 5,
    title: 'Huy động vốn đầu tư qua thị trường chứng khoán',
    sections: [
      '5.1. Bản chất và chức năng huy động vốn đầu tư của TTCK sơ cấp',
      '5.2. Huy động vốn qua phát hành chứng khoán',
      '5.3. Bảo lãnh phát hành chứng khoán',
      '5.4. Bản cáo bạch trong phát hành chứng khoán ra công chúng',
    ],
  },
  6: {
    chapter: 6,
    title: 'Hoạt động đầu tư trên thị trường vốn',
    sections: [
      '6.1. Nhà đầu tư và bảo vệ nhà đầu tư trên thị trường vốn',
      '6.2. Giao dịch trên Sở giao dịch chứng khoán',
      '6.3. Giao dịch mua - bán chứng khoán trên thị trường tập trung',
      '6.4. Một số giao dịch đặc biệt',
      '6.5. Hệ thống đăng ký, lưu ký, bù trừ và thanh toán chứng khoán',
    ],
  },
  7: {
    chapter: 7,
    title: 'Xác định lãi suất và định giá tài sản đầu tư trên thị trường vốn',
    sections: [
      '7.1. Lý thuyết lãi suất và lý thuyết cơ cấu kỳ hạn lãi suất',
      '7.2. Xác định giá trị tài sản trên thị trường vốn',
      '7.3. Các chỉ báo thị trường',
      '7.4. Phân tích đầu tư trên thị trường chứng khoán',
    ],
  },
  8: {
    chapter: 8,
    title: 'Thị trường công cụ nợ và thị trường tín dụng thuê mua',
    sections: [
      '8.1. Thị trường trái phiếu chính phủ',
      '8.2. Thị trường trái phiếu doanh nghiệp và các thị trường nợ khác',
      '8.3. Thị trường tín dụng thuê mua (Leasing Market)',
    ],
  },
  9: {
    chapter: 9,
    title: 'Quỹ đầu tư chứng khoán',
    sections: [
      '9.1. Khái niệm và sự cần thiết của quỹ đầu tư',
      '9.2. Phân loại quỹ đầu tư chứng khoán',
      '9.3. Chiến lược đầu tư và cơ chế quản lý quỹ đầu tư chứng khoán',
      '9.4. Định giá chứng chỉ đầu tư và đánh giá danh mục đầu tư',
    ],
  },
};
