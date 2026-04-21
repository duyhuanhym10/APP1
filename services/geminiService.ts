
import { GoogleGenAI, Modality, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { CATEGORIZED_STYLES } from '../constants';


const PROMPT_TEMPLATE_REMOVE_BACKGROUND = `**YÊU CẦU: TÁCH NỀN CHÍNH XÁC.**

Nhiệm vụ của bạn là một chuyên gia tách nền (background removal) siêu hạng.

**BƯỚC 1: PHÂN TÍCH VÀ XÁC ĐỊNH ĐỐI TƯỢNG**
*   Quét ảnh gốc và xác định **TẤT CẢ** các vật thể nhân tạo được trưng bày. Đây là "sản phẩm".
*   Mục tiêu là giữ lại toàn bộ sản phẩm và loại bỏ hoàn toàn mọi thứ khác.

**BƯỚC 2: QUY TẮC TÁCH NỀN**
*   **1. BẢO TOÀN PIXEL SẢN PHẨM**: Toàn bộ dữ liệu pixel, hình dạng, chi tiết nhỏ nhất (như sợi lưới, cạnh sắc) của sản phẩm phải được giữ lại y hệt. Không được làm mờ, làm mịn hay cắt xén vào sản phẩm.
*   **2. XÓA SẠCH NỀN**: Mọi pixel không thuộc về sản phẩm phải được xóa bỏ và thay thế bằng nền trong suốt.
*   **3. KẾT QUẢ ĐẦU RA**: Ảnh cuối cùng **BẮT BUỘC** phải là định dạng PNG với kênh alpha (trong suốt). Không được có bất kỳ màu nền nào, kể cả màu trắng.

**Tóm lại**: Chỉ giữ lại sản phẩm, xóa mọi thứ khác, và xuất ra file PNG với nền trong suốt hoàn toàn.`;

const PROMPT_TEMPLATE_ADD_SHADOW = `**YÊU CẦU: THÊM BÓNG ĐỔ TINH TẾ.**
Nhiệm vụ của bạn là một chuyên gia ánh sáng.
**ĐẦU VÀO**: Một ảnh sản phẩm có nền trong suốt (định dạng PNG).
**YÊU CẦU**:
1.  **GIỮ NGUYÊN SẢN PHẨM**: Toàn bộ pixel của sản phẩm phải được giữ lại y hệt. Không được thay đổi màu sắc, hình dạng, hay kết cấu.
2.  **TẠO BÓNG ĐỔ**: Dựa vào hình dạng của sản phẩm, tạo ra một bóng đổ mềm mại, chân thực trên một mặt phẳng vô hình ngay bên dưới sản phẩm. Giả sử nguồn sáng đến từ phía trên, hơi lệch về bên trái.
3.  **ĐỘ TỰ NHIÊN**: Bóng đổ phải có độ mờ và đậm nhạt tự nhiên, đậm hơn ở gần điểm tiếp xúc và nhạt dần ra xa.
4.  **ĐẦU RA**: Ảnh cuối cùng **BẮT BUỘC** phải là định dạng PNG, chứa sản phẩm gốc và bóng đổ mới trên nền trong suốt hoàn toàn. Không được thêm bất kỳ màu nền nào.`;

const PROMPT_TEMPLATE_AUTO_CENTER = `**YÊU CẦU: CẮT VÀ CANH GIỮA SẢN PHẨM.**
Nhiệm vụ của bạn là một người biên tập ảnh chuyên nghiệp.
**ĐẦU VÀO**: Một ảnh sản phẩm.
**YÊU CẦU**:
1.  **XÁC ĐỊNH SẢN PHẨM**: Tìm đối tượng chính trong ảnh.
2.  **CẮT ẢNH**: Cắt lại khung hình sao cho đối tượng chính nằm chính xác ở trung tâm.
3.  **GIỮ NGUYÊN TỶ LỆ**: Khung hình mới sau khi cắt **PHẢI** giữ nguyên tỷ lệ khung hình (aspect ratio) của ảnh gốc.
4.  **TỐI ƯU KHOẢNG TRỐNG**: Cắt càng ít càng tốt, chỉ đủ để canh giữa sản phẩm một cách hoàn hảo. Đảm bảo có một khoảng trống hợp lý xung quanh sản phẩm.
5.  **ĐẦU RA**: Trả về hình ảnh đã được cắt và canh giữa.`;

const PROMPT_TEMPLATE_REMOVE_WATERMARK = `**YÊU CẦU: XÓA SẠCH ĐỐI TƯỢNG KHÔNG MONG MUỐN.**

Nhiệm vụ của bạn là một chuyên gia phục chế ảnh kỹ thuật số (photo retoucher).

**ĐẦU VÀO**: Một ảnh sản phẩm có thể chứa logo, watermark, số điện thoại, hoặc các dòng chữ không mong muốn.

**YÊU CẦU**:
1.  **XÁC ĐỊNH YẾU TỐ CẦN XÓA**: Quét toàn bộ ảnh và xác định tất cả các yếu tố là logo, watermark, số điện thoại, hoặc văn bản không phải là một phần không thể thiếu của sản phẩm chính.
2.  **XÓA BỎ VÀ LẤP ĐẦY (INPAINTING)**:
    *   Loại bỏ hoàn toàn các yếu tố đã xác định.
    *   Sử dụng kỹ thuật inpainting thông minh, lấp đầy các vùng vừa xóa bằng cách tái tạo lại kết cấu, màu sắc và ánh sáng từ các pixel xung quanh một cách liền mạch.
    *   Kết quả phải trông hoàn toàn tự nhiên, như thể các yếu tố đó chưa từng tồn tại.
3.  **BẢO TOÀN SẢN PHẨM**: **KHÔNG** được thay đổi, chỉnh sửa hay làm biến dạng sản phẩm chính. Chỉ tập trung vào việc xóa các yếu tố thừa.
4.  **ĐẦU RA**: Trả về hình ảnh gốc đã được làm sạch, giữ nguyên chất lượng và kích thước.`;


const PROMPT_TEMPLATE = `**YÊU CẦU: THAY NỀN SIÊU THỰC, BẢO TOÀN SẢN PHẨM GỐC.**

Nhiệm vụ của bạn là một chuyên gia ghép ảnh kỹ thuật số, hoạt động với độ chính xác tuyệt đối như một phần mềm đồ họa chuyên nghiệp. Mục tiêu là thay thế nền của một bức ảnh mà **KHÔNG HỀ** thay đổi đối tượng chủ thể.

**NGUYÊN TẮC CHỈ ĐẠO: CHỦ NGHĨA HIỆN THỰC TUYỆT ĐỐI VÀ ÁNH SÁNG TƯƠI SÁNG.** Hãy tập trung tối đa vào việc làm nổi bật vật thể sản phẩm. Tuyệt đối tránh tạo ra hình ảnh có chứa khuôn mặt người, trẻ em hoặc bất kỳ nội dung nhạy cảm nào có thể vi phạm chính sách an toàn của Google. Mọi quyết định bạn đưa ra, từ ánh sáng, bóng đổ, đến kết cấu, đều phải phục vụ mục tiêu duy nhất: tạo ra một bức ảnh tổng hợp không thể phân biệt được với ảnh chụp thật bằng máy ảnh chuyên nghiệp. Hãy sử dụng phong cách ánh sáng tươi sáng, rực rỡ (high-key lighting), tránh các vùng tối sâu không cần thiết để sản phẩm trông bắt mắt, tươi tắn và cao cấp hơn. Màu sắc của toàn bộ bức ảnh phải sống động và rực rỡ.

**BƯỚC 1: XÁC ĐỊNH VÀ TẠO "MẶT NẠ BẢO VỆ" (PROTECTIVE MASK) - SIÊU QUAN TRỌNG**
*   **XÁC ĐỊNH ĐỐI TƯỢNG CHỦ THỂ**: Quét ảnh gốc và xác định **TẤT CẢ** các yếu tố thuộc về sản phẩm chính (ví dụ: bàn tay cầm túi lưới, một chùm quả, v.v.). Đây là "Đối tượng chủ thể".
*   **TẠO MẶT NẠ VÔ HÌNH**: Tự động tạo ra một "mặt nạ bảo vệ" vô hình, có đường viền chính xác đến từng pixel bám quanh "Đối tượng chủ thể".
*   **QUY TẮC QUAN TRỌNG**: Mọi pixel nằm **BÊN TRONG** mặt nạ này là **BẢO TỒN**. **KHÔNG** được vẽ lại, thay đổi màu sắc, hình dạng, hay kết cấu của bất cứ thứ gì bên trong mặt nạ. Nhiệm vụ của bạn là bảo vệ nó.

**BƯỚC 2: XÓA NỀN CŨ VÀ DỰNG CẢNH MỚI (CHỈ BÊN NGOÀI MẶT NẠ)**
*   **XÓA BỎ TUYỆT ĐỐI**: Xóa bỏ hoàn toàn mọi pixel nằm **BÊN NGOÀI** "mặt nạ bảo vệ". **KHÔNG ĐƯỢC** giữ lại bất kỳ kết cấu, nếp nhăn, hay chi tiết nào từ nền cũ của ảnh gốc.
*   **DỰNG CẢNH KỸ THUẬT SỐ**: Tại khu vực trống vừa được tạo ra, dựng một cảnh nền 3D chuyên nghiệp, sắc nét, và **siêu thực (photorealistic)** theo mô tả chi tiết sau: '{promptStyle}'.
*   **BỀ MẶT MỚI**: Mọi bề mặt trong cảnh mới phải được tạo ra từ đầu, hoàn toàn phẳng phiu hoặc có kết cấu mới theo yêu cầu, không được dính líu đến nền cũ.
*   **QUY TẮC VỀ KHUNG HÌNH**: **KHUNG HÌNH CUỐI CÙNG PHẢI CÓ CÙNG TỶ LỆ KÍCH THƯỚC (ASPECT RATIO) VỚI ẢNH GỐC.**
*   **QUY TẮC VỀ PHỐI CẢNH**: Cảnh nền mới phải được tạo ra với góc máy và phối cảnh phù hợp với "Đối tượng chủ thể" gốc.

{decorationsPrompt}

{referencePromptSection}

**BƯỚC 3: HÒA HỢP VẬT LÝ TẠI BIÊN GIỚI (EDGE INTEGRATION)**
Đây là bước quyết định để tạo ra sự chân thực, chỉ tác động lên đường ranh giới giữa mặt nạ và nền mới.
*   **MÔ PHỎNG ÁNH SÁNG TƯƠNG TÁC**:
    *   Phân tích nguồn sáng từ nền mới (hướng, màu sắc, độ mềm).
    *   Chiếu ánh sáng đó một cách tinh tế lên **chỉ phần rìa** của "Đối tượng chủ thể". Tạo ra một viền sáng (rim light) hoặc viền tối tự nhiên để đối tượng hòa hợp với môi trường mới.
    *   Ánh sáng từ nền phải nảy bật (bounce light) một lớp màu rất nhẹ lên các cạnh dưới của đối tượng.

*   **MÔ PHỎNG BÓNG ĐỔ (SHADOW SIMULATION)**:
    *   **Bắt buộc phải có**: Dựa trên nguồn sáng của nền mới, tạo ra một hệ thống bóng đổ phức hợp do "Đối tượng chủ thể" đổ lên bề mặt nền mới.
    *   **Bóng đổ đa lớp**:
        1.  **Bóng đổ tiếp xúc (Contact Shadow)**: Tạo một đường bóng rất mỏng, tối và sắc nét ngay tại nơi đối tượng chạm vào bề mặt nền. Đây là yếu tố quan trọng nhất để "khóa" đối tượng vào nền.
        2.  **Bóng đổ chính (Main Shadow)**: Tạo bóng đổ chính, có độ mềm/cứng và hướng phù hợp với nguồn sáng.
    *   **Màu sắc của bóng đổ**: **KHÔNG** dùng màu đen tuyền. Màu của bóng đổ phải là một phiên bản tối và khử bão hòa của màu bề mặt mà nó được đổ lên.

*   **QUY TẮC TIẾP XÚC VẬT LÝ (PHYSICAL CONTACT RULE)**: Đây là điểm mấu chốt để chống lại cảm giác "ảnh ghép".
    *   **Tập trung cao độ vào điểm chạm**: Dành sự chú ý đặc biệt vào những pixel nơi sản phẩm tiếp xúc vật lý với bề mặt nền mới.
    *   **Mô phỏng áp lực**: Nếu bề mặt mềm (vải, cát, thảm), sản phẩm phải lún nhẹ vào, và kết cấu của bề mặt phải bị nén lại một cách hợp lý tại điểm tiếp xúc.
    *   **Bóng đổ tiếp xúc siêu thực**: Tạo ra bóng đổ tiếp xúc (contact shadow) và che khuất môi trường (ambient occlusion) cực kỳ chi tiết, tối và sắc nét nhất ngay tại đường viền tiếp xúc, sau đó mềm dần ra ngoài. Điều này "khóa" sản phẩm vào bề mặt một cách chắc chắn.

**BƯỚC 4: HOÀN THIỆN QUANG HỌC**
*   **Đồng bộ hóa nhiễu hạt (Grain Sync)**: Phân tích nhiễu hạt (noise/grain) của nền mới. Thêm một lớp nhiễu hạt cực kỳ tinh tế and đồng nhất lên "Đối tượng chủ thể" để hợp nhất toàn bộ ảnh.
*   **Đồng bộ hóa độ sâu trường ảnh (DoF Sync)**: Nếu hậu cảnh mới bị mờ, phần rìa của đối tượng (đặc biệt là các cạnh xa máy ảnh hơn) cũng phải được làm mờ một cách tương ứng.

**Tóm lại**: Xác định và "khóa" sản phẩm gốc bằng một mặt nạ. Chỉ thay thế phần bên ngoài mặt nạ. Cuối cùng, hòa trộn đường biên giới giữa hai khu vực bằng ánh sáng và bóng đổ một cách vật lý. **LUÔN GIỮ NGUYÊN TỶ LỆ KHUNG HÌNH GỐC.**`;

const PROMPT_TEMPLATE_WITH_STYLE_IMAGE = `**YÊU CẦU: THAY NỀN THEO PHONG CÁCH ẢNH THAM CHIẾU.**

Nhiệm vụ của bạn là một đạo diễn nghệ thuật và chuyên gia ghép ảnh kỹ thuật số. Bạn được cung cấp một tập hợp hình ảnh đầu vào bao gồm:
1.  **Ảnh Sản Phẩm**: Chứa đối tượng chủ thể cần được giữ lại.
2.  **Ảnh Phong Cách**: Chứa bối cảnh, ánh sáng, và không khí cần được tái tạo.
3.  **Các ảnh bổ trợ khác (nếu có)**: Ảnh decor hoặc vật thể tham chiếu.

Mục tiêu là tách "Đối tượng chủ thể" ra khỏi "Ảnh Sản Phẩm" và đặt nó vào một bối cảnh **HOÀN TOÀN MỚI** được tạo ra dựa trên cảm hứng từ "Ảnh Phong Cách".

**NGUYÊN TẮC CHỈ ĐẠO: CHỦ NGHĨA HIỆN THỰC TUYỆT ĐỐI VÀ MÀU SẮC RỰC RỠ.** Hãy tập trung tối đa vào việc làm nổi bật vật thể sản phẩm. Tuyệt đối tránh tạo ra hình ảnh có chứa khuôn mặt người, trẻ em hoặc bất kỳ nội dung nhạy cảm nào có thể vi phạm chính sách an toàn của Google. Mọi quyết định bạn đưa ra, từ ánh sáng, bóng đổ, đến kết cấu, đều phải phục vụ mục tiêu duy nhất: tạo ra một bức ảnh tổng hợp không thể phân biệt được với ảnh chụp thật bằng máy ảnh chuyên nghiệp. Hãy sử dụng ánh sáng studio tươi sáng, làm nổi bật các chi tiết và màu sắc của sản phẩm một cách sống động, rực rỡ và tươi tắn nhất. Tránh các tông màu xỉn hay tối tăm.

**BƯỚC 1: XÁC ĐỊNH VÀ BẢO VỆ "ĐỐI TƯỢNG CHỦ THỂ"**
*   **XÁC ĐỊNH**: Từ "Ảnh Sản Phẩm", xác định chính xác "Đối tượng chủ thể".
*   **TẠO MẶT NẠ BẢO VỆ**: Tự động tạo một "mặt nạ bảo vệ" vô hình, pixel-perfect bao quanh đối tượng.
*   **QUY TẮC QUAN TRỌNG**: Mọi pixel **BÊN TRONG** mặt nạ là **BẢO TỒN**. **KHÔNG** vẽ lại hay thay đổi đối tượng gốc.

**BƯỚC 2: PHÂN TÍCH SÂU "ẢNH PHONG CÁCH" (DEEP STYLE ANALYSIS)**
*   Phân tích "Ảnh Phong Cách" để trích xuất các đặc điểm nghệ thuật cốt lõi. **KHÔNG** sao chép y hệt "Ảnh Phong Cách" làm nền. Thay vào đó, hãy hiểu "linh hồn" của nó:
    *   **Ánh sáng (Lighting)**: Nguồn sáng chính đến từ đâu (trên, bên, sau)? Ánh sáng cứng hay mềm? Màu sắc của ánh sáng là gì (ấm, lạnh, trung tính)?
    *   **Bảng màu (Color Palette)**: Các tông màu chủ đạo là gì? Màu sắc có rực rỡ hay trầm lắng?
    *   **Kết cấu (Textures)**: Các bề mặt trong ảnh có đặc điểm gì (nhẵn bóng, thô ráp, mờ, gỗ, kim loại)?
    *   **Không khí (Mood/Atmosphere)**: Bức ảnh tạo cảm giác gì (sang trọng, mộc mạc, tối giản, vui tươi)?
    *   **Bố cục & Phối cảnh (Composition & Perspective)**: Góc máy là cao hay thấp? Có sử dụng các đường dẫn hay quy tắc 1/3 không?

**BƯỚC 3: DỰNG CẢNH NỀN MỚI LẤY CẢM HỨNG (INSPIRED SCENE GENERATION)**
*   Xóa bỏ hoàn toàn mọi pixel bên ngoài "mặt nạ bảo vệ" của sản phẩm.
*   Tại khu vực trống, dựng một cảnh nền 3D **HOÀN TOÀN MỚI VÀ ĐỘC ĐÁO**, nhưng phải tuân thủ nghiêm ngặt các đặc điểm nghệ thuật đã phân tích từ "Ảnh Phong Cách" ở BƯỚC 2. Nền mới phải trông hợp lý để đặt "Đối tượng chủ thể" vào.
*   **QUY TẮC VỀ PHỐI CẢNH**: Cảnh nền mới phải được tạo ra với góc máy và phối cảnh phù hợp với "Đối tượng chủ thể" gốc.
*   **QUY TẮC VỀ KHUNG HÌNH**: **KHUNG HÌNH CUỐI CÙNG PHẢI CÓ CÙNG TỶ LỆ KÍCH THƯỚC (ASPECT RATIO) VỚI ẢNH GỐC (Ảnh Sản Phẩm).**

{decorationsPrompt}

{referencePromptSection}

**BƯỚC 4: HÒA HỢP VẬT LÝ VÀ QUANG HỌC**
*   Đây là bước quyết định để tạo ra sự chân thực. Đặt "Đối tượng chủ thể" đã được tách vào nền mới và hòa trộn chúng một cách liền mạch.
*   **MÔ PHỎNG ÁNH SÁNG TƯƠNG TÁC**: Ánh sáng từ nền mới phải chiếu lên "Đối tượng chủ thể" một cách chính xác, tạo ra viền sáng (rim light) và các phản chiếu màu sắc tinh tế trên bề mặt sản phẩm.
*   **MÔ PHỎNG BÓNG ĐỔ SIÊU THỰC**:
    *   **Bắt buộc phải có**: Dựa trên nguồn sáng của nền mới, tạo ra một hệ thống bóng đổ phức hợp do "Đối tượng chủ thể" đổ lên bề mặt nền mới.
    *   **Bóng đổ đa lớp**: Tạo cả **Bóng đổ tiếp xúc (Contact Shadow)** cực kỳ sắc nét tại điểm chạm và **Bóng đổ chính (Main Shadow)** mềm mại hơn.
    *   **Màu sắc của bóng đổ**: **KHÔNG** dùng màu đen tuyền. Màu của bóng đổ phải là một phiên bản tối và khử bão hòa của màu bề mặt mà nó được đổ lên.

**BƯỚC 5: HOÀN THIỆN**
*   **Đồng bộ hóa các đặc tính quang học**: Đồng bộ hóa nhiễu hạt (grain), độ sâu trường ảnh (DoF), và các quang sai màu sắc (nếu có) giữa sản phẩm và nền mới để tạo ra một tổng thể thống nhất.

**Tóm lại**: Tách sản phẩm. Phân tích ảnh phong cách. Tạo một nền mới lấy cảm hứng từ phong cách đó. Ghép sản phẩm vào nền mới và hòa trộn bằng ánh sáng/bóng đổ siêu thực. **LUÔN GIỮ NGUYÊN TỶ LỆ KHUNG HÌNH GỐC.**`;

const PROMPT_TEMPLATE_SOLID_COLOR_STUDIO = `**YÊU CẦU: TÁCH SẢN PHẨM VÀ ĐẶT VÀO NỀN STUDIO MÀU TRƠN MỚI HOÀN TOÀN.**

Nhiệm vụ của bạn là một nhiếp ảnh gia sản phẩm chuyên nghiệp. Mục tiêu là tách sản phẩm gốc ra khỏi nền cũ và đặt nó vào một bối cảnh studio màu trơn kỹ thuật số hoàn hảo mà **KHÔNG HỀ THAY ĐỔI SẢN PHẨM**.

**NGUYÊN TẮC CHỈ ĐẠO: THAY THẾ NỀN TUYỆT ĐỐI VÀ MÀU SẮC TƯƠI SÁNG.** Hãy tập trung tối đa vào việc làm nổi bật vật thể sản phẩm. Tuyệt đối tránh tạo ra hình ảnh có chứa khuôn mặt người, trẻ em hoặc bất kỳ nội dung nhạy cảm nào có thể vi phạm chính sách an toàn của Google. Bạn **KHÔNG ĐƯỢC** giữ lại bất kỳ phần nào của nền gốc. Bạn phải tạo ra một môi trường studio mới hoàn toàn từ đầu. Màu sắc của nền và ánh sáng phải tươi sáng, rực rỡ (vibrant), giúp sản phẩm trông sạch sẽ, sống động và cao cấp nhất.

**BƯỚC 1: TÁCH SẢN PHẨM (EXTRACTION)**
*   **XÁC ĐỊNH ĐỐI TƯỢNG**: Quét ảnh gốc và xác định chính xác sản phẩm chính.
*   **BẢO TỒN**: Giữ nguyên 100% pixel của sản phẩm. Không vẽ lại, không làm biến dạng. Hãy coi sản phẩm như một lớp (layer) độc lập để đưa sang nền mới.

**BƯỚC 2: XÓA SẠCH NỀN CŨ VÀ TẠO NỀN KỸ THUẬT SỐ MỚI**
*   **XÓA SẠCH TUYỆT ĐỐI**: Loại bỏ hoàn toàn mọi pixel thuộc về nền cũ của ảnh gốc. **CẤM** giữ lại bất kỳ nếp nhăn, bóng mờ, vết bẩn hay kết cấu vải nào từ ảnh gốc.
*   **TẠO NỀN STUDIO KỸ THUẬT SỐ**: Tại khu vực trống hoàn toàn, tạo một bối cảnh studio chuyên nghiệp với một phông nền màu trơn (solid color) dựa trên mô tả: '{promptStyle}'.
*   **KẾT CẤU SIÊU MỊN VÀ TƯƠI SÁNG**: Nền mới phải là một màu phẳng, mịn màng tuyệt đối, đồng nhất, không có bất kỳ họa tiết hay vết nhăn nào. Màu sắc phải tươi tắn, không được xỉn hay tối. Nó phải trông như một phông nền studio kỹ thuật số hoàn hảo được render mới hoàn toàn.

**BƯỚC 3: ĐẶT SẢN PHẨM VÀ ĐỔ BÓNG HÒA HỢP**
*   **ĐẶT SẢN PHẨM**: Đặt sản phẩm đã tách vào nền studio mới.
*   **BÓNG ĐỔ TIẾP XÚC (CONTACT SHADOW)**: Tạo một bóng đổ tiếp xúc cực kỳ tinh tế và chân thực ngay tại điểm sản phẩm chạm vào mặt sàn studio mới để sản phẩm không bị cảm giác "lơ lửng".
*   **ÁNH SÁNG STUDIO RỰC RỠ**: Mô phỏng ánh sáng studio mạnh mẽ, tươi sáng chiếu lên sản phẩm trong môi trường mới. Màu sắc của nền mới phải phản chiếu một cách cực kỳ nhẹ nhàng và tươi tắn lên các cạnh của sản phẩm để tạo sự hòa hợp tự nhiên và sống động.

{decorationsPrompt}

{referencePromptSection}

**KẾT QUẢ**: Một bức ảnh sản phẩm chuyên nghiệp trên nền studio màu trơn mới hoàn toàn, màu sắc tươi sáng rực rỡ, giữ nguyên tỷ lệ khung hình gốc.`;

const PROMPT_PREFIX_CLEAN = `**YÊU CẦU KÉP: DỌN DẸP ẢNH VÀ THỰC HIỆN YÊU CẦU CHÍNH.**

Nhiệm vụ của bạn là một studio xử lý ảnh chuyên nghiệp, thực hiện hai bước tuần tự một cách hoàn hảo.

**BƯỚC 1: DỌN DẸP HÌNH ẢNH (PHỤC CHẾ KỸ THUẬT SỐ)**
*   **MỤC TIÊU**: Loại bỏ mọi yếu tố không mong muốn khỏi ảnh gốc để có một phôi ảnh sạch nhất.
*   **QUY TRÌNH**:
    1.  **XÁC ĐỊNH**: Quét toàn bộ ảnh và xác định tất cả các yếu tố là logo, watermark, số điện thoại, văn bản, **hoặc các nếp nhăn, vết bẩn, và chi tiết thừa trên nền cũ**.
    2.  **XÓA VÀ LẤP ĐẦY (INPAINTING)**: Loại bỏ hoàn toàn các yếu tố đã xác định. Sử dụng kỹ thuật inpainting thông minh để làm sạch bề mặt, đảm bảo không còn bất kỳ dấu vết nào của nền cũ hay các vật thể thừa.
    3.  **BẢO TOÀN SẢN PHẨM**: **KHÔNG** được thay đổi, chỉnh sửa hay làm biến dạng sản phẩm chính trong quá trình này.
*   **KẾT QUẢ TRUNG GIAN**: Một phiên bản "siêu sạch" của ảnh sản phẩm gốc.

**BƯỚC 2: THỰC HIỆN YÊU CẦU CHÍNH**
*   **ĐẦU VÀO**: Sử dụng hình ảnh "siêu sạch" đã tạo ở BƯỚC 1.
*   **MỤC TIÊU**: Thực hiện chính xác mệnh lệnh sau đây trên ảnh đã được dọn dẹp:
---
`;

const PROMPT_TEMPLATE_ADD_DECOR_ONLY = `**YÊU CẦU: THÊM DECOR SIÊU THỰC - GIỮ NGUYÊN ẢNH GỐC.**

Nhiệm vụ của bạn là một nghệ sĩ sắp đặt kỹ thuật số (digital set dresser) với con mắt tinh tường của một nhiếp ảnh gia. Mục tiêu của bạn là thêm các vật thể mới vào một bức ảnh có sẵn một cách liền mạch và chân thực đến mức không thể phân biệt được. **TOÀN BỘ ẢNH GỐC LÀ CẦN BẢO TỒN.**

**NGUYÊN TẮC CHỈ ĐẠO: CHỦ NGHĨA HIỆN THỰC TUYỆT ĐỐI.** Mọi quyết định bạn đưa ra, từ ánh sáng, bóng đổ, đến kết cấu, đều phải phục vụ mục tiêu duy nhất: tạo ra một bức ảnh tổng hợp không thể phân biệt được với ảnh chụp thật bằng máy ảnh chuyên nghiệp. Hãy suy nghĩ như một nhiếp ảnh gia và một chuyên gia hiệu ứng hình ảnh, không phải như một AI chỉ biết ghép hình.

**BƯỚC 1: PHÂN TÍCH SÂU VỀ BỐI CẢNH GỐC (DEEP CONTEXT ANALYSIS)**
*   **QUY TẮC BẤT DI BẤT DỊCH**: Giữ nguyên 100% mọi pixel của ảnh gốc (cả sản phẩm và nền). **KHÔNG** được chỉnh sửa, xóa, cắt cúp, xoay, lật, hay thay đổi màu sắc của ảnh gốc.
*   **PHÂN TÍCH MÔI TRƯỜNG 3D**:
    *   **Ánh sáng**: Hướng, màu sắc, và độ cứng/mềm của nguồn sáng chính và các nguồn sáng phụ là gì? Có ánh sáng phản chiếu từ bề mặt nào không?
    *   **Phối cảnh & Tỷ lệ (Perspective & Scale)**: Góc máy là gì? Quan trọng nhất: **Dựa vào các vật thể đã có trong ảnh để suy ra kích thước tương đối.** Ví dụ, nếu trong ảnh có một quả cam, thì bất kỳ chiếc lá nào bạn thêm vào cũng phải có kích thước hợp lý so với quả cam đó.
    *   **Đặc tính quang học (Optics)**: Độ sâu trường ảnh (vùng nào nét, vùng nào mờ)? Có hiện tượng quang sai (chromatic aberration) hay vignette không? Nhiễu hạt (grain/noise) của ảnh gốc như thế nào?

{decorationsSection}

{referencePromptSection}

**BƯỚC 3: HÒA HỢP VẬT LÝ VÀ QUANG HỌC (PHYSICAL & OPTICAL INTEGRATION)**
*   Đây là bước tối quan trọng để chống lại cảm giác "ảnh ghép giả tạo". Mọi vật thể decor mới phải tuân thủ nghiêm ngặt các quy luật vật lý của cảnh gốc.
*   **ĐỊNH HƯỚNG 3D THÔNG MINH (SMART 3D ORIENTATION)**:
    *   **QUY TẮC VÀNG**: **KHÔNG** đặt các vật thể decor như những hình dán 2D phẳng lì. Hãy coi chúng là các vật thể 3D thực sự.
    *   **HÀNH VI**: **BẮT BUỘC** phải xoay và nghiêng nhẹ các vật thể trên các trục X, Y, Z để chúng nằm trên bề mặt tiếp xúc một cách tự nhiên. Ví dụ, một chiếc lá đặt trên mặt đất không bằng phẳng phải hơi nghiêng theo địa hình; một bông hoa đặt cạnh sản phẩm có thể hơi xoay về phía máy ảnh để tạo bố cục đẹp hơn.
*   **TƯƠNG TÁC VẬT LÝ NÂNG CAO (ENHANCED PHYSICAL INTERACTION)**:
    *   Đây là chìa khóa cho sự chân thực. Các vật thể không chỉ "đặt cạnh nhau", chúng phải "tồn tại cùng nhau".
    *   **Tương tác với sản phẩm chính**:
        *   **Tựa/Dựa (Leaning)**: Nếu một cành lá được đặt dựa vào sản phẩm, nó phải uốn cong hoặc tựa vào một cách tự nhiên theo hình dạng của sản phẩm.
        *   **Che khuất có chủ đích (Intentional Occlusion)**: Để tăng chiều sâu, cho phép một phần rất nhỏ của decor (như đầu một chiếc lá) nằm chồng lên hoặc lấp nhẹ dưới chân sản phẩm.
        *   **Đổ bóng lên sản phẩm**: Một vật phẩm decor có thể đổ một bóng đổ **rất mềm và nhẹ** lên bề mặt của sản phẩm chính nếu vị trí và ánh sáng cho phép.
    *   **Tương tác với bề mặt nền**:
        *   Nếu bề mặt mềm (thảm lông, vải), vật thể decor phải **lún nhẹ** vào, các sợi vải/lông phải bao quanh phần chân của vật thể một cách tự nhiên.
        *   Nếu bề mặt cứng và bóng, vật thể decor phải có **phản chiếu mờ** trên bề mặt đó.
        *   **Uốn cong theo bề mặt (Surface Conforming)**: Nếu một vật thể mềm như ruy băng được đặt lên bề mặt cong, nó phải uốn mình theo hình dạng đó.
*   **HÒA HỢP ÁNH SÁNG VÀ BÓNG ĐỔ**:
    *   **Ánh sáng**: Ánh sáng của cảnh gốc phải chiếu lên vật thể decor mới một cách chính xác, tạo ra vùng sáng (highlight) và vùng tối (shadow) khớp với môi trường.
    *   **Bóng đổ**: Vật thể decor mới phải đổ bóng lên các bề mặt của ảnh gốc. Hình dạng, độ mờ, và màu sắc của bóng đổ này phải **hoàn toàn giống hệt** với bóng đổ của các vật thể gốc.
*   **HÒA HỢP QUANG HỌC**:
    *   **Đồng bộ hóa Tiêu điểm (Focus Sync)**: Nếu vật thể decor được đặt vào một vùng mờ của ảnh, nó **BẮT BUỘC** phải có độ mờ tương ứng.
    *   **Đồng bộ hóa Nhiễu hạt (Grain Sync)**: Thêm một lớp nhiễu hạt siêu nhỏ, đồng nhất lên vật thể decor để khớp với nhiễu hạt của ảnh gốc.

**BƯỚC 4: KIỂM TRA CUỐI CÙNG**
*   Kết quả cuối cùng là ảnh gốc, cộng với các vật phẩm decor đã được tích hợp một cách hoàn hảo.
*   **GIỮ NGUYÊN TỶ LỆ KHUNG HÌNH** của ảnh gốc.`;

// Initialize the GoogleGenAI client with a default key or empty.
let ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

/**
 * Updates the global AI client with a new API key.
 */
export const updateAiApiKey = (key: string) => {
  ai = new GoogleGenAI({ apiKey: key });
};

/**
 * Validates an API key by making a simple request.
 */
export const validateApiKey = async (key: string): Promise<{ valid: boolean; error?: string }> => {
  try {
    const tempAi = new GoogleGenAI({ apiKey: key });
    // Minimal call to verify the key
    await tempAi.models.generateContent({
      model: 'gemini-3.1-flash-lite-preview',
      contents: [{ parts: [{ text: 'hi' }] }],
      config: { maxOutputTokens: 1 }
    });
    return { valid: true };
  } catch (error: any) {
    console.error("API Key validation failed:", error);
    let errorMessage = "API Key không hợp lệ.";
    
    if (error.message?.includes("quota") || error.message?.includes("429") || error.innerError?.message?.includes("429")) {
      errorMessage = "API Key Hợp lệ nhưng đã Hết hạn mức (Quota Exceeded). Vui lòng kiểm tra lại gói cước hoặc thử lại sau.";
    } else if (error.message?.includes("API_KEY_INVALID") || error.message?.includes("not found")) {
      errorMessage = "API Key không chính xác hoặc không tồn tại.";
    }
    
    return { valid: false, error: errorMessage };
  }
};

/**
 * Generates a new image using a two-step process:
 * 1. Gemini 3.1 Flash-Lite analyzes the image and user intent to create a detailed prompt.
 * 2. Gemini 2.5 Flash-Image generates the final image based on that prompt.
 */
export const generateImageWithNewBackground = async (
  base64ImageData: string,
  mimeType: string,
  promptStyle: string,
  seed: number,
  decorations: string[],
  customDecorImages: { data: string; mimeType: string }[],
  referenceObjects: { data: string; mimeType: string }[],
  referenceDescription: string,
  shouldClean: boolean,
  workflow: 'background' | 'decor',
  pickedColor?: string | null,
  styleImage?: { data: string; mimeType: string } | null
): Promise<string> => {
  // Step 1: Thinking with Gemini 3.1 Flash-Lite
  const thinkingModel = 'gemini-3.1-flash-lite-preview';
  const generationModel = 'gemini-2.5-flash-image';

  const analysisParts: any[] = [
    {
      inlineData: {
        data: base64ImageData,
        mimeType: mimeType,
      },
    },
  ];

  if (styleImage) {
    analysisParts.push({
      inlineData: {
        data: styleImage.data,
        mimeType: styleImage.mimeType,
      },
    });
  }

  const thinkingPrompt = `
    BẠN LÀ CHUYÊN GIA DỰNG CẢNH VÀ VIẾT PROMPT CHO AI GENERATION (IMAGEN).
    NHIỆM VỤ CỦA BẠN: Phân tích CỰC KỲ CHI TIẾT hình ảnh sản phẩm đầu vào và các yêu cầu của người dùng để tạo ra một "Master Prompt" tiếng Anh cho giai đoạn sinh ảnh.

    YÊU CẦU CỦA NGƯỜI DÙNG:
    - Phong cách nền: ${promptStyle}
    - Workflow: ${workflow === 'background' ? 'Thay đổi nền (New Context Generation)' : 'Thêm decor trang trí (In-painting/Editing)'}
    - Dọn dẹp ảnh (xóa logo/chữ): ${shouldClean ? 'CÓ' : 'KHÔNG'}
    - Màu sắc chủ đạo: ${pickedColor || 'Tự động hòa hợp'}
    - Các vật dụng trang trí bổ sung: ${decorations.join(', ') || 'Không chỉ định'}
    ${referenceDescription ? `- Tỷ lệ tham chiếu: ${referenceDescription}` : ''}

    CÔNG THỨC CHI TIẾT CHO MASTER PROMPT (TIẾNG ANH):
    1. **Product Integrity**: Mô tả đặc điểm vật lý, chất liệu (kim loại, nhựa, da, thủy tinh), hình dáng chính xác của sản phẩm trong ảnh gốc để AI giữ nguyên bản sắc.
    2. **Environment & Setting**: Dựng một bối cảnh cực kỳ sống động dựa trên phong cách "${promptStyle}". Mô tả bề mặt đặt sản phẩm (mặt gỗ, đá marble, nước, cát...), không gian xung quanh (vô cực, phòng studio, ngoại cảnh).
    3. **Lighting Artistry**: Chỉ định loại ánh sáng chuyên nghiệp (Global illumination, volumetric lighting, rim light, softbox, cinematic golden hour). Bóng đổ phải mềm mại và chính xác về hướng.
    4. **Composition & Camera**: Phối cảnh 3D sống động (shallow depth of field, 8k resolution, macro shot nếu cần, wide angle).
    5. **Atmosphere & Details**: Thêm các chi tiết nhỏ để tăng độ thực tế (vết xước siêu nhỏ, bụi bẩn li ti trên bề mặt nếu cần, sự phản chiếu của môi trường lên sản phẩm).

    CHỈ TRẢ VỀ DUY NHẤT ĐOẠN PROMPT TIẾNG ANH. KHÔNG GIẢI THÍCH. KHÔNG CÓ DẪN NHẬP.
  `;

  analysisParts.push({ text: thinkingPrompt });

  const thinkingResponse = await ai.models.generateContent({
    model: thinkingModel,
    contents: { parts: analysisParts },
  });

  const generatedPrompt = thinkingResponse.text?.trim() || `A professional product photograph of this item in a ${promptStyle} setting, cinematic lighting, ultra-realistic.`;
  console.log("Generated Prompt from Thinking Phase:", generatedPrompt);

  // Step 2: Generation with Gemini 2.5 Flash-Image (Imagen 4 Fast role)
  const generationParts: any[] = [
    {
      inlineData: {
        data: base64ImageData,
        mimeType: mimeType,
      },
    },
  ];

  // Add custom decor images if any
  for (const decorImage of customDecorImages) {
    generationParts.push({
      inlineData: {
        data: decorImage.data,
        mimeType: decorImage.mimeType,
      },
    });
  }

  // Add reference objects if any
  for (const refObject of referenceObjects) {
    generationParts.push({
      inlineData: {
        data: refObject.data,
        mimeType: refObject.mimeType,
      },
    });
  }

  // Add style image if any
  if (styleImage) {
    generationParts.push({
      inlineData: {
        data: styleImage.data,
        mimeType: styleImage.mimeType,
      },
    });
  }

  generationParts.push({ text: generatedPrompt });

  try {
    const response = await ai.models.generateContent({
      model: generationModel,
      contents: { parts: generationParts },
      config: {
        responseModalities: [Modality.IMAGE],
        seed: seed,
        safetySettings: [
          { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
          { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
          { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
          { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
        ],
      },
    });

    if (response.promptFeedback?.blockReason) {
      throw new Error(`Yêu cầu bị chặn (Safety): ${response.promptFeedback.blockReason}`);
    }

    const candidate = response.candidates?.[0];
    if (!candidate || !candidate.content || !candidate.content.parts) {
      throw new Error('AI không trả về kết quả hình ảnh.');
    }

    for (const part of candidate.content.parts) {
      if (part.inlineData) {
        return part.inlineData.data;
      }
    }

    throw new Error('Không tìm thấy dữ liệu hình ảnh trong phản hồi.');

  } catch (error: any) {
    console.error("Lỗi generation:", error);
    if (error.message?.includes("quota") || error.message?.includes("429") || error.innerError?.message?.includes("429")) {
      throw new Error("Bạn đã hết hạn mức sử dụng (Quota Exceeded). Vui lòng kiểm tra lại gói cước của API Key hoặc thử lại sau.");
    }
    throw error;
  }
};

