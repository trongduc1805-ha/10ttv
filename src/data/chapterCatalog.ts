import { ChapterSectionGroup } from '../types';

export interface ChapterCatalogItem {
  chapter: number;
  title: string;
  sections: string[];
  groups: ChapterSectionGroup[];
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
    groups: [
      {
        title: '1.1. Khái niệm và các hình thái biểu hiện của thị trường vốn',
        subsections: [
          '1.1.1. Khái niệm thị trường vốn',
          '1.1.2. Lịch sử ra đời của thị trường vốn',
          '1.1.3a. Thị trường sơ cấp & thị trường thứ cấp',
          '1.1.3b. Thị trường tập trung, OTC & theo hàng hóa',
        ],
      },
      {
        title: '1.2. Vai trò của thị trường vốn đối với đầu tư và phát triển kinh tế',
        subsections: [
          '1.2.1. Tập trung và tích tụ vốn đầu tư',
          '1.2.2. Thúc đẩy sử dụng vốn có hiệu quả',
          '1.2.3. Thu hút vốn đầu tư nước ngoài',
          '1.2.4. Đa dạng hóa và mở rộng cơ hội đầu tư',
          '1.2.5. Một số vai trò khác của thị trường vốn',
        ],
      },
      {
        title: '1.3. Các chủ thể tham gia thị trường vốn',
        subsections: [
          '1.3.1. Tổ chức phát hành',
          '1.3.2. Nhà đầu tư',
          '1.3.3a. Khái niệm & nghiệp vụ công ty chứng khoán',
          '1.3.3b. Điều kiện cấp phép, chứng chỉ & nghĩa vụ CTCK',
          '1.3.4. Cơ quan quản lý nhà nước về thị trường vốn',
          '1.3.5. Các chủ thể khác tham gia thị trường vốn',
        ],
      },
      {
        title: '1.4. Cơ chế quản lý và giám sát thị trường vốn',
        subsections: [
          '1.4.1. Cơ chế quản lý và giám sát thị trường vốn',
          '1.4.2. Ba mươi nguyên tắc quản lý TTCK của IOSCO (Hộp 1.2)',
        ],
      },
    ],
  },
  2: {
    chapter: 2,
    title: 'Các công cụ đầu tư trên thị trường vốn',
    sections: [
      '2.1. Một số loại công cụ đầu tư chủ yếu trên thị trường vốn',
      '2.2. Rủi ro trong đầu tư vào các công cụ thị trường vốn',
    ],
    groups: [
      {
        title: '2.1. Một số loại công cụ đầu tư chủ yếu trên thị trường vốn',
        subsections: [
          '2.1.1a. Cổ phiếu: Khái niệm, đặc điểm & quyền lợi cổ đông',
          '2.1.1b. Cổ phiếu phổ thông (Common stock)',
          '2.1.1c. Cổ phiếu ưu đãi (Preferred stock)',
          '2.1.2a. Trái phiếu: Khái niệm, đặc điểm & lãi suất',
          '2.1.2b. Trái phiếu: Ưu thế, biến động giá & thời điểm đầu tư',
          '2.1.2c. Phân loại trái phiếu (hình thức, chính phủ & doanh nghiệp)',
          '2.1.3. Chứng khoán có thể chuyển đổi (Convertible securities)',
          '2.1.4.1a. Quyền chọn: Khái niệm, trạng thái & giá trị nội tại',
          '2.1.4.1b. Quyền chọn: Lợi nhuận, phòng vệ rủi ro & thanh khoản',
          '2.1.4.2. Hợp đồng tương lai (Futures)',
          '2.1.4.3. Quyền mua cổ phần (Rights)',
          '2.1.4.4. Chứng quyền (Warrants)',
        ],
      },
      {
        title: '2.2. Rủi ro trong đầu tư vào các công cụ thị trường vốn',
        subsections: [
          '2.2.1.1a. Rủi ro hệ thống: Lạm phát, luật pháp, chính trị & lãi suất',
          '2.2.1.1b. Rủi ro hệ thống: Thị trường, sức mua & tỷ giá',
          '2.2.1.2. Rủi ro phi hệ thống (Un-systematic risk)',
          '2.2.2. Lượng hóa rủi ro trong đầu tư trên thị trường vốn',
          '2.2.3. Lựa chọn công cụ đầu tư khi tính đến rủi ro',
        ],
      },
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
    groups: [
      {
        title: '3.1. Lý thuyết danh mục đầu tư',
        subsections: [
          '3.1.1. Một số khái niệm cơ bản (Tỷ suất sinh lời & phương sai)',
          '3.1.2. Đo lường lợi nhuận kỳ vọng của danh mục đầu tư',
          '3.1.3. Đo lường rủi ro của danh mục đầu tư',
          '3.1.4. Đa dạng hóa danh mục đầu tư',
        ],
      },
      {
        title: '3.2. Lý thuyết thị trường vốn',
        subsections: [
          '3.2.1. Các giả định về hành vi nhà đầu tư',
          '3.2.2. Các giả định về thị trường vốn',
          '3.2.3. Nội dung Lý thuyết thị trường vốn',
        ],
      },
      {
        title: '3.3. Mô hình định giá tài sản vốn (CAPM)',
        subsections: [
          '3.3.1. Giả thiết của mô hình định giá tài sản vốn (CAPM)',
          '3.3.2. Nội dung của mô hình định giá tài sản vốn (CAPM)',
        ],
      },
      {
        title: '3.4. Lý thuyết thị trường hiệu quả',
        subsections: [
          '3.4.1. Tầm quan trọng của một thị trường hiệu quả',
          '3.4.2. Sự phát triển của Lý thuyết thị trường hiệu quả',
          '3.4.3. Các dạng thị trường hiệu quả (Yếu, Trung bình, Mạnh)',
        ],
      },
      {
        title: '3.5. Một số lý thuyết khác',
        subsections: [
          '3.5.1. Lý thuyết kinh doanh chênh lệch (APT)',
          '3.5.2. Lý thuyết cấu trúc vốn hiện đại (Học thuyết MM)',
        ],
      },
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
    groups: [
      {
        title: '4.1. Quyền chọn (Options)',
        subsections: [
          '4.1.1. Đặc điểm và lợi ích của quyền chọn',
          '4.1.2.1. Quyền chọn mua (Call option)',
          '4.1.2.2. Quyền chọn bán (Put option)',
          '4.1.3. Các vị thế quyền chọn và chứng khoán cơ sở',
          '4.1.4a. Cơ chế quyền chọn: Trạng thái (ITM/ATM/OTM) & giá trị nội tại',
          '4.1.4b. Cơ chế quyền chọn: Ký quỹ (naked/covered) & chiến lược spread',
          '4.1.5. Các nhân tố ảnh hưởng đến giá phí quyền chọn',
        ],
      },
      {
        title: '4.2. Giao dịch tương lai (Futures)',
        subsections: [
          '4.2.1. Đặc điểm và quy định hợp đồng tương lai',
          '4.2.2. Cơ chế thực hiện giao dịch tương lai',
          '4.2.3. Sự khác nhau giữa hợp đồng tương lai và quyền chọn',
        ],
      },
      {
        title: '4.3. Hoán đổi (Swaps)',
        subsections: [
          '4.3a. Khái niệm và cơ chế hoán đổi lãi suất (Swaps)',
          '4.3b. Ví dụ minh họa và dòng lưu kim hoán đổi',
        ],
      },
      {
        title: '4.4. Hợp đồng kỳ hạn (Forward)',
        subsections: [
          '4.4a. Hợp đồng kỳ hạn: Khái niệm, giá giao hàng & giá kỳ hạn',
          '4.4b. Kỳ hạn ngoại hối, bảo hộ, đầu cơ & giá trị đáo hạn',
        ],
      },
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
    groups: [
      {
        title: '5.1. Bản chất và chức năng huy động vốn đầu tư của TTCK sơ cấp',
        subsections: [
          '5.1.1. Bản chất của huy động vốn qua TTCK',
          '5.1.2. Chức năng của thị trường chứng khoán sơ cấp',
        ],
      },
      {
        title: '5.2. Huy động vốn qua phát hành chứng khoán',
        subsections: [
          '5.2.1 & 5.2.2. Phát hành riêng lẻ và phát hành ra công chúng',
          '5.2.3. Lợi ích của phát hành chứng khoán ra công chúng',
          '5.2.4. Điều kiện phát hành chứng khoán lần đầu ra công chúng',
          '5.2.5.1. Chuẩn bị hồ sơ đăng ký phát hành',
          '5.2.5.2. Nộp hồ sơ xin phép phát hành lên UBCKNN',
          '5.2.5.3. Phân phối chứng khoán',
        ],
      },
      {
        title: '5.3. Bảo lãnh phát hành chứng khoán',
        subsections: [
          '5.3.1 & 5.3.2. Khái niệm và các phương thức bảo lãnh phát hành',
          '5.3.3. Chủ thể tham gia và quy trình bảo lãnh phát hành',
        ],
      },
      {
        title: '5.4. Bản cáo bạch trong phát hành chứng khoán ra công chúng',
        subsections: [
          '5.4.1. Khái niệm và sự cần thiết của Bản cáo bạch',
          '5.4.2. Kết cấu, nội dung và cách thức đọc Bản cáo bạch',
        ],
      },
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
    groups: [
      {
        title: '6.1. Nhà đầu tư và bảo vệ nhà đầu tư trên thị trường vốn',
        subsections: [
          '6.1.1 & 6.1.2. Khái niệm và phân loại nhà đầu tư',
          '6.1.3. Bảo vệ nhà đầu tư trên thị trường vốn',
          '6.1.4. Giao dịch nội gián và kiểm soát giao dịch nội gián',
        ],
      },
      {
        title: '6.2. Giao dịch trên Sở giao dịch chứng khoán',
        subsections: [
          '6.2.1. Khái niệm Sở giao dịch chứng khoán',
          '6.2.2. Quyền và nghĩa vụ của Sở giao dịch chứng khoán',
          '6.2.3. Thành viên giao dịch tại Sở giao dịch chứng khoán',
          '6.2.4. Niêm yết chứng khoán (khái niệm, tiêu chuẩn, hồ sơ)',
          '6.2.5. Nguyên tắc hoạt động của Sở giao dịch chứng khoán',
          '6.2.6. Cơ cấu tổ chức của Sở giao dịch chứng khoán',
        ],
      },
      {
        title: '6.3. Giao dịch mua - bán chứng khoán trên thị trường tập trung',
        subsections: [
          '6.3.1. Lựa chọn nhà môi giới',
          '6.3.2a. Mở tài khoản: Thông tin & các loại tài khoản giao dịch',
          '6.3.2b. Hợp đồng mở tài khoản giao dịch chứng khoán',
          '6.3.3. Đặt lệnh giao dịch',
          '6.3.4. Định giá và nguyên tắc so khớp lệnh trên SGDCK',
          '6.3.5 & 6.3.6. Chăm sóc đầu tư, đơn vị giao dịch, yết giá & biên độ',
        ],
      },
      {
        title: '6.4. Một số giao dịch đặc biệt',
        subsections: [
          '6.4.1–6.4.5. Giao dịch khối, lô lẻ, không cổ tức, không hưởng quyền, ngân quỹ',
          '6.4.6. Giao dịch ký quỹ (Margin trading)',
          '6.4.7. Bán khống (Short sale)',
          '6.4.8. Chia tách, gộp cổ phiếu',
          '6.4.9. Đầu tư trên thị trường OTC',
        ],
      },
      {
        title: '6.5. Hệ thống đăng ký, lưu ký, bù trừ và thanh toán chứng khoán',
        subsections: [
          '6.5.1. Sự cần thiết của hệ thống đăng ký, lưu ký, bù trừ, thanh toán',
          '6.5.2. Đăng ký chứng khoán',
          '6.5.3. Lưu ký chứng khoán',
          '6.5.4 & 6.5.5. Bù trừ và thanh toán chứng khoán, tiền',
        ],
      },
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
    groups: [
      {
        title: '7.1. Lý thuyết lãi suất và lý thuyết cơ cấu kỳ hạn lãi suất',
        subsections: [
          '7.1.1. Lý thuyết lãi suất',
          '7.1.2. Lý thuyết cơ cấu kỳ hạn lãi suất',
          '7.1.3. Xác định lãi suất trên thị trường vốn',
        ],
      },
      {
        title: '7.2. Xác định giá trị tài sản trên thị trường vốn',
        subsections: [
          '7.2.1–7.2.3. Định giá trái phiếu, cổ phiếu ưu đãi & cổ phiếu phổ thông',
        ],
      },
      {
        title: '7.3. Các chỉ báo thị trường',
        subsections: [
          '7.3.1. Chỉ số giá cổ phiếu (Khái niệm & phương pháp tính)',
          '7.3.2. Một số chỉ báo khác',
          '7.3.3. Một số chỉ số giá chứng khoán trên thế giới',
          '7.3.4. Thông tin trên thị trường & giá tham chiếu',
        ],
      },
      {
        title: '7.4. Phân tích đầu tư trên thị trường chứng khoán',
        subsections: [
          '7.4.1.1 & 7.4.1.2. Phân tích cơ bản & kinh tế vĩ mô',
          '7.4.1.3.1. Phân tích tài chính: Căn cứ phân tích (Báo cáo tài chính)',
          '7.4.1.3.2. Phân tích tài chính: Các chỉ tiêu phân tích',
          '7.4.2. Phân tích kỹ thuật (Technical analysis)',
        ],
      },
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
    groups: [
      {
        title: '8.1. Thị trường trái phiếu chính phủ',
        subsections: [
          '8.1.1. Thị trường trái phiếu chính phủ trong nước',
          '8.1.2. Thị trường trái phiếu quốc tế',
        ],
      },
      {
        title: '8.2. Thị trường trái phiếu doanh nghiệp và các thị trường nợ khác',
        subsections: [
          '8.2.1. Thị trường trái phiếu doanh nghiệp',
          '8.2.2. Thị trường vay thế chấp',
        ],
      },
      {
        title: '8.3. Thị trường tín dụng thuê mua (Leasing Market)',
        subsections: [
          '8.3.1. Khái niệm và vai trò của thị trường tín dụng thuê mua',
          '8.3.2. Đặc trưng giao dịch thuê thuần & phân biệt thuê vận hành',
          '8.3.3. Các loại hợp đồng thuê mua chủ yếu',
          '8.3.4. Quy trình thuê mua, quyết định thuê & giá thuê',
        ],
      },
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
    groups: [
      {
        title: '9.1. Khái niệm và sự cần thiết của quỹ đầu tư',
        subsections: [
          '9.1. Khái niệm và sự cần thiết của quỹ đầu tư',
        ],
      },
      {
        title: '9.2. Phân loại quỹ đầu tư chứng khoán',
        subsections: [
          '9.2. Phân loại quỹ đầu tư chứng khoán',
        ],
      },
      {
        title: '9.3. Chiến lược đầu tư và cơ chế quản lý quỹ đầu tư chứng khoán',
        subsections: [
          '9.3.1. Chiến lược đầu tư chứng khoán',
          '9.3.2.1. Cơ chế quản lý quỹ: Nhà đầu tư',
          '9.3.2.2–9.3.3. Công ty quản lý quỹ, ngân hàng giám sát & giải thể',
        ],
      },
      {
        title: '9.4. Định giá chứng chỉ đầu tư và đánh giá danh mục đầu tư',
        subsections: [
          '9.4. Định giá chứng chỉ quỹ & đánh giá danh mục (Jensen, Treynor, Sharpe)',
        ],
      },
    ],
  },
};
