/**
 * Hỏi WhatsApp avatar người hoặc thông tin nhóm mà không ra (không trả ảnh / nhóm, trả trống, hoặc báo lỗi):
 * hỏi lại sau một ngày, tổng cộng tối đa ngần này lần rồi thôi - tài khoản đã xóa / bị khóa, nhóm đã rời / giải
 * tán thì hỏi mãi cũng không ra, chỉ thêm lệnh gọi WhatsApp vô ích. WhatsApp trả thông tin là xong (đếm về 0).
 */
export const MAX_LOOKUP_ATTEMPTS = 3;
