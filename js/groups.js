// The 50 topics in 10 families of five.
export const GROUPS = ['Kinh doanh', 'Văn phòng', 'Nhân sự', 'Mua hàng và kho', 'Tài chính', 'Quản lý', 'Ăn uống và sự kiện', 'Du lịch', 'Giải trí', 'Sức khỏe']
  .map((name, i) => ({ name, topicIds: [1, 2, 3, 4, 5].map((n) => i * 5 + n) }));
