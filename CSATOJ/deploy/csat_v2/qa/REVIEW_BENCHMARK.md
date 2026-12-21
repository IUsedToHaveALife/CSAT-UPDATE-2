# So sánh mô hình nhận xét tháng trên CSAT UPDATE 2 local

Bộ đo chạy trên CPU qua hàm `monthReview` của repo CSAT-Learning-Portal đặt cạnh thư mục CSATOJ. Đầu vào là các tình huống giả lập, gồm 5 hồ sơ phát lại từ dữ kiện mẫu đã ghi ở giai đoạn 7 và 8. Không đọc cơ sở dữ liệu, không đăng nhập Portal, không sửa bản nháp, không tự động đổi mô hình trên cổng 3116.

## Chạy lại

Mở PowerShell 7 tại thư mục CSATOJ. Cần Node hỗ trợ `stripTypeScriptTypes`, Python 3 và `node-llama-cpp@3.22.4` trong `.local/month-ai`. Chỉ cài khi máy chưa có thư viện.

```powershell
npm install --prefix .local/month-ai node-llama-cpp@3.22.4
```

Chạy với ba tệp đã có trên máy.

```powershell
pwsh -NoProfile -File deploy/csat_v2/qa/review_benchmark.ps1
```

Nếu thiếu tệp, thêm `-FetchMissing` để tải trọng số còn thiếu. Tệp công khai của [4B Instruct 2507](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF), [8B](https://huggingface.co/unsloth/Qwen3-8B-GGUF) và [14B](https://huggingface.co/unsloth/Qwen3-14B-GGUF) có tổng dung lượng khoảng 16,5 GB. Giữ các tệp trong `.local/month-ai` đã được Git bỏ qua. SHA256 phải khớp trước khi đo. Nếu máy đang có sẵn 4B, chỉ cần thêm khoảng 14 GB. Chạy lần lượt từng mô hình để giảm nhu cầu bộ nhớ. Tránh tạo nhận xét trên ứng dụng hoặc chạy tác vụ nặng cùng lúc khi đo thời gian.

Kết quả ở thư mục mới trong `outputs`. Trong thư mục báo cáo, mở `blind.html` để chấm ẩn tên trước khi xem kết quả, hoặc `index.html` để đọc số liệu. Điểm lưu riêng theo từng tệp trên trình duyệt. Tệp `manifest.json` ghi cấu hình. Các tệp JSONL ghi kết quả từng ca, mã băm câu lệnh và số lần gọi mô hình. `metrics.json` ghi số liệu tổng hợp. Có thể kiểm tra giao diện với Edge và Playwright bằng `python deploy/csat_v2/qa/review_benchmark_browser.py THU_MUC_KET_QUA`.

## Cách so sánh

- Để giảm nhu cầu bộ nhớ, cả ba lượt dùng ngữ cảnh 1.024 token và lô 128 token. Portal giữ cấu hình 4.096 và 256. Cả ba lượt dùng cùng phiên bản bộ sinh nhận xét, dữ kiện, lời nhắc, tham số và hạt giống. 8B và 14B được yêu cầu trả lời trực tiếp để tương thích bản 4B Instruct. Không thu thập phần suy luận nội bộ.
- Tách 15 ca do quy tắc xử lý khỏi 17 ca gọi mô hình. Trong 8 ca chọn cách luyện chỉ có 6 ca có nhiều hơn một phương án. Chọn hợp lệ chưa nói lên gợi ý đó có phù hợp với học sinh hay không.
- Với 9 ca biên tập, tách bản được sửa, bản trả nguyên văn và trường hợp giữ nguyên vì không có gợi ý an toàn. Kiểm tra cụm từ và số liệu chỉ giúp phát hiện một số lỗi. Đọc lại câu gốc để nhận biết đổi nghĩa, thêm nhận định, bỏ điều kiện hay diễn đạt khó hiểu.
- Mỗi ca chính chạy một lần. S06 và E01 chạy thêm hai lần, dùng hạt giống 2 và 3. Thời gian nạp được tách khỏi độ trễ của từng ca. Tệp mô hình đã được đọc để kiểm tra SHA256 nên không coi số đo khởi tạo là thời gian từ đĩa nguội. Thời gian không bao gồm truy vấn hồ sơ, xử lý giao diện, lưu nháp hoặc gửi.
- Chấm ẩn tên trên trình duyệt riêng, đọc ghi chú rồi chọn Dùng ngay, Cần sửa hoặc Viết lại cho mỗi bản. Tải điểm xuống trước khi đổi trình duyệt hoặc chuyển máy. Các ca chạy lặp và các ca do quy tắc xử lý không tham gia tỷ lệ chấm mô hình. Không coi các chỉ số tự động là kết quả chấm của gia sư.

Dùng `node deploy/csat_v2/qa/review_benchmark_tokens.cjs` để kiểm tra độ dài lời nhắc với từng bộ tách token.

Nếu cần đo riêng một mô hình, chạy `node deploy/csat_v2/qa/review_benchmark.cjs 8b THU_MUC_KET_QUA` với mã `4b`, `8b` hoặc `14b`. Mỗi mã chỉ được ghi một lần trong cùng thư mục. Dùng `python deploy/csat_v2/qa/review_benchmark_report.py THU_MUC_KET_QUA` khi đủ ba lượt. Có thể chỉ định danh sách mã đã chạy sau đường dẫn để xem báo cáo tạm.
