BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE public.classes DROP CONSTRAINT classes_program_code_check;
ALTER TABLE public.classes ADD CONSTRAINT classes_program_code_check CHECK(program_code IN
 ('A','AB','AC','ABC','E','K','PREVOI','A1','A2','B','C','A1B','A2B','BC'));

-- Each module is ordered by OJ lesson, not the number embedded in a contest code.
CREATE TABLE csat_internal.course_modules (
 module text PRIMARY KEY, lessons jsonb NOT NULL, topics text[] NOT NULL
);
INSERT INTO csat_internal.course_modules VALUES
 ('A1','[{"classwork":"A1-khoa-2026-02-L01-TL","homework":"A1-khoa-2026-02-L01-VN"},{"classwork":"A1-khoa-2026-02-L02-TL","homework":"A1-khoa-2026-02-L02-VN"},{"classwork":"A1-khoa-2026-02-L03-TL","homework":"A1-khoa-2026-02-L03-VN"},{"classwork":"A1-khoa-2026-02-L04-TL","homework":"A1-khoa-2026-02-L04-VN"},{"classwork":"A1-khoa-2026-02-L05-TL","homework":"A1-khoa-2026-02-L05-VN"},{"classwork":"A1-khoa-2026-02-L06-TL","homework":"A1-khoa-2026-02-L06-VN"},{"classwork":"A1-khoa-2026-02-L07-TL","homework":"A1-khoa-2026-02-L07-VN"},{"classwork":"A1-khoa-2026-02-L08-TL","homework":"A1-khoa-2026-02-L08-VN"},{"classwork":"A1-khoa-2026-02-L09-TL","homework":"A1-khoa-2026-02-L09-VN"},{"classwork":"A1-khoa-2026-02-L10-TL","homework":"A1-khoa-2026-02-L10-VN"},{"classwork":"A1-khoa-2026-02-L11-TL","homework":"A1-khoa-2026-02-L11-VN"},{"classwork":"A1-khoa-2026-02-L12-TL","homework":"A1-khoa-2026-02-L12-VN"},{"classwork":"A1-khoa-2026-02-L13-TL","homework":"A1-khoa-2026-02-L13-VN"},{"classwork":"A1-khoa-2026-02-L14-TL","homework":"A1-khoa-2026-02-L14-VN"},{"classwork":"A1-khoa-2026-02-L15-TL","homework":"A1-khoa-2026-02-L15-VN"},{"classwork":"A1-khoa-2026-02-L16-TL","homework":"A1-khoa-2026-02-L16-VN"},{"classwork":"A1-khoa-2026-02-L17-TL","homework":"A1-khoa-2026-02-L17-VN"},{"classwork":"A1-khoa-2026-02-L18-TL","homework":"A1-khoa-2026-02-L18-VN"},{"classwork":"A1-khoa-2026-02-L19-TL","homework":"A1-khoa-2026-02-L19-VN"},{"classwork":"A1-khoa-2026-02-L20-TL","homework":"A1-khoa-2026-02-L20-VN"},{"classwork":"A1-khoa-2026-02-L21-TL","homework":"A1-khoa-2026-02-L21-VN"},{"classwork":"A1-khoa-2026-02-L22-TL","homework":"A1-khoa-2026-02-L22-VN"},{"classwork":"A1-khoa-2026-02-L23-TL","homework":"A1-khoa-2026-02-L23-VN"},{"classwork":"A1-khoa-2026-02-L24-TL","homework":"A1-khoa-2026-02-L24-VN"},{"classwork":"A1-khoa-2026-02-L25-TL","homework":"A1-khoa-2026-02-L25-VN"}]',ARRAY['A01','A02','A03','A04','A05','A06','A07','A08','A09']),
 ('A2','[{"classwork":"A2-khoa-2026-01-L01-TL","homework":"A2-khoa-2026-01-L01-VN"},{"classwork":"A2-khoa-2026-01-L01C-TL","homework":"A2-khoa-2026-01-L01C-VN"},{"classwork":"A2-khoa-2026-01-L02-TL","homework":"A2-khoa-2026-01-L02-VN"},{"classwork":"A2-khoa-2026-01-L04-TL","homework":"A2-khoa-2026-01-L04-VN"},{"classwork":"A2-khoa-2026-01-L03-TL","homework":"A2-khoa-2026-01-L03-VN"},{"classwork":"A2-khoa-2026-01-L05-TL","homework":"A2-khoa-2026-01-L05-VN"},{"classwork":"A2-khoa-2026-01-L06-TL","homework":"A2-khoa-2026-01-L06-VN"},{"classwork":"A2-khoa-2026-01-L07-TL","homework":"A2-khoa-2026-01-L07-VN"},{"classwork":"A2-khoa-2026-01-L07P-TL","homework":"A2-khoa-2026-01-L07P-VN"},{"classwork":"A2-khoa-2026-01-L08-TL","homework":"A2-khoa-2026-01-L08-VN"},{"classwork":"A2-khoa-2026-01-L09-TL","homework":"A2-khoa-2026-01-L09-VN"},{"classwork":"A2-khoa-2026-01-L10-TL","homework":"A2-khoa-2026-01-L10-VN"},{"classwork":"A2-khoa-2026-01-L11-TL","homework":"A2-khoa-2026-01-L11-VN"},{"classwork":"A2-khoa-2026-01-L11P-TL","homework":"A2-khoa-2026-01-L11P-VN"},{"classwork":"A2-khoa-2026-01-L12-TL","homework":"A2-khoa-2026-01-L12-VN"},{"classwork":"A2-khoa-2026-01-L13-TL","homework":"A2-khoa-2026-01-L13-VN"},{"classwork":"A2-khoa-2026-01-L14-TL","homework":"A2-khoa-2026-01-L14-VN"},{"classwork":"A2-khoa-2026-01-L15-TL","homework":"A2-khoa-2026-01-L15-VN"},{"classwork":"A2-khoa-2026-01-L16-TL","homework":"A2-khoa-2026-01-L16-VN"},{"classwork":"A2-khoa-2026-01-L16G-TL","homework":"A2-khoa-2026-01-L16G-VN"},{"classwork":"A2-khoa-2026-01-L17-TL","homework":"A2-khoa-2026-01-L17-VN"},{"classwork":"A2-khoa-2026-01-L18-TL","homework":"A2-khoa-2026-01-L18-VN"},{"classwork":"A2-khoa-2026-01-L18P1-TL","homework":"A2-khoa-2026-01-L18P1-VN"},{"classwork":"A2-khoa-2026-01-L18P2-TL","homework":"A2-khoa-2026-01-L18P2-VN"},{"classwork":"A2-khoa-2026-01-L19-TL","homework":"A2-khoa-2026-01-L19-VN"},{"classwork":"A2-khoa-2026-01-L19F-TL","homework":"A2-khoa-2026-01-L19F-VN"},{"classwork":"A2-khoa-2026-01-L20-TL","homework":"A2-khoa-2026-01-L20-VN"},{"classwork":"A2-khoa-2026-01-L20S-TL","homework":"A2-khoa-2026-01-L20S-VN"},{"classwork":"A2-khoa-2026-01-L21-TL","homework":"A2-khoa-2026-01-L21-VN"},{"classwork":"A2-khoa-2026-01-L21P-TL","homework":"A2-khoa-2026-01-L21P-VN"},{"classwork":"A2-khoa-2026-01-L22-TL","homework":"A2-khoa-2026-01-L22-VN"},{"classwork":"A2-khoa-2026-01-L23-TL","homework":"A2-khoa-2026-01-L23-VN"},{"classwork":"A2-khoa-2026-01-L24-TL","homework":"A2-khoa-2026-01-L24-VN"},{"classwork":"A2-khoa-2026-01-L25-TL","homework":"A2-khoa-2026-01-L25-VN"},{"classwork":"A2-khoa-2026-01-L26-TL","homework":"A2-khoa-2026-01-L26-VN"},{"classwork":"A2-khoa-2026-01-L26P-TL","homework":"A2-khoa-2026-01-L26P-VN"},{"classwork":"A2-khoa-2026-01-L27-TL","homework":"A2-khoa-2026-01-L27-VN"},{"classwork":"A2-khoa-2026-01-L28-TL","homework":"A2-khoa-2026-01-L28-VN"},{"classwork":"A2-khoa-2026-01-L29-TL","homework":"A2-khoa-2026-01-L29-VN"},{"classwork":"A2-khoa-2026-01-L30-TL","homework":"A2-khoa-2026-01-L30-VN"},{"classwork":"A2-khoa-2026-01-L31-TL","homework":"A2-khoa-2026-01-L31-VN"},{"classwork":"A2-khoa-2026-01-L32-TL","homework":"A2-khoa-2026-01-L32-VN"}]',ARRAY['A01','A02','A03','A04','A05','A06','A07','A08','A09']),
 ('B','[{"classwork":"B2-khoa-2026-01-L01-TL","homework":"B2-khoa-2026-01-L01-VN"},{"classwork":"B2-khoa-2026-01-L02-TL","homework":"B2-khoa-2026-01-L02-VN"},{"classwork":"B2-khoa-2026-01-L03-TL","homework":"B2-khoa-2026-01-L03-VN"},{"classwork":"B2-khoa-2026-01-L04-TL","homework":"B2-khoa-2026-01-L04-VN"},{"classwork":"B2-khoa-2026-01-L05-TL","homework":"B2-khoa-2026-01-L05-VN"},{"classwork":"B2-khoa-2026-01-L06-TL","homework":"B2-khoa-2026-01-L06-VN"},{"classwork":"B2-khoa-2026-01-L07-TL","homework":"B2-khoa-2026-01-L07-VN"},{"classwork":"B2-khoa-2026-01-L08-TL","homework":"B2-khoa-2026-01-L08-VN"},{"classwork":"B2-khoa-2026-01-L09-TL","homework":"B2-khoa-2026-01-L09-VN"},{"classwork":"B2-khoa-2026-01-L10-TL","homework":"B2-khoa-2026-01-L10-VN"},{"classwork":"B2-khoa-2026-01-L11-TL","homework":"B2-khoa-2026-01-L11-VN"},{"classwork":"B2-khoa-2026-01-L12-TL","homework":"B2-khoa-2026-01-L12-VN"},{"classwork":"B2-khoa-2026-01-L13-TL","homework":"B2-khoa-2026-01-L13-VN"},{"classwork":"B2-khoa-2026-01-L14-TL","homework":"B2-khoa-2026-01-L14-VN"},{"classwork":"B2-khoa-2026-01-L15-TL","homework":"B2-khoa-2026-01-L15-VN"},{"classwork":"B2-khoa-2026-01-L16-TL","homework":"B2-khoa-2026-01-L16-VN"},{"classwork":"B2-khoa-2026-01-L17-TL","homework":"B2-khoa-2026-01-L17-VN"},{"classwork":"B2-khoa-2026-01-L18-TL","homework":"B2-khoa-2026-01-L18-VN"},{"classwork":"B2-khoa-2026-01-L19-TL","homework":"B2-khoa-2026-01-L19-VN"},{"classwork":"B2-khoa-2026-01-L20-TL","homework":"B2-khoa-2026-01-L20-VN"},{"classwork":"B2-khoa-2026-01-L21-TL","homework":"B2-khoa-2026-01-L21-VN"},{"classwork":"B2-khoa-2026-01-L22-TL","homework":"B2-khoa-2026-01-L22-VN"},{"classwork":"B2-khoa-2026-01-L23-TL","homework":"B2-khoa-2026-01-L23-VN"},{"classwork":"B2-khoa-2026-01-L24-TL","homework":"B2-khoa-2026-01-L24-VN"},{"classwork":"B2-khoa-2026-01-L25-TL","homework":"B2-khoa-2026-01-L25-VN"},{"classwork":"B2-khoa-2026-01-L26-TL","homework":"B2-khoa-2026-01-L26-VN"},{"classwork":"B2-khoa-2026-01-L27-TL","homework":"B2-khoa-2026-01-L27-VN"},{"classwork":"B2-khoa-2026-01-L28-TL","homework":"B2-khoa-2026-01-L28-VN"},{"classwork":"B2-khoa-2026-01-L29-TL","homework":"B2-khoa-2026-01-L29-VN"},{"classwork":"B2-khoa-2026-01-L30-TL","homework":"B2-khoa-2026-01-L30-VN"},{"classwork":"B2-khoa-2026-01-L31-TL","homework":"B2-khoa-2026-01-L31-VN"},{"classwork":"B2-khoa-2026-01-L32-TL","homework":"B2-khoa-2026-01-L32-VN"},{"classwork":"B2-khoa-2026-01-L33-TL","homework":"B2-khoa-2026-01-L33-VN"},{"classwork":"B2-khoa-2026-01-L34-TL","homework":"B2-khoa-2026-01-L34-VN"},{"classwork":"B2-khoa-2026-01-L35-TL","homework":"B2-khoa-2026-01-L35-VN"},{"classwork":"B2-khoa-2026-01-L36-TL","homework":"B2-khoa-2026-01-L36-VN"},{"classwork":"B2-khoa-2026-01-L37-TL","homework":"B2-khoa-2026-01-L37-VN"},{"classwork":"B2-khoa-2026-01-L38-TL","homework":"B2-khoa-2026-01-L38-VN"},{"classwork":"B2-khoa-2026-01-L39-TL","homework":"B2-khoa-2026-01-L39-VN"},{"classwork":"B2-khoa-2026-01-L40-TL","homework":"B2-khoa-2026-01-L40-VN"},{"classwork":"B2-khoa-2026-01-L41-TL","homework":"B2-khoa-2026-01-L41-VN"},{"classwork":"B2-khoa-2026-01-L42-TL","homework":"B2-khoa-2026-01-L42-VN"},{"classwork":"B2-khoa-2026-01-L43-TL","homework":"B2-khoa-2026-01-L43-VN"},{"classwork":"B2-khoa-2026-01-L44-TL","homework":"B2-khoa-2026-01-L44-VN"},{"classwork":"B2-khoa-2026-01-L45-TL","homework":"B2-khoa-2026-01-L45-VN"},{"classwork":"B2-khoa-2026-01-L46-TL","homework":"B2-khoa-2026-01-L46-VN"},{"classwork":"B2-khoa-2026-01-L47-TL","homework":"B2-khoa-2026-01-L47-VN"},{"classwork":"B2-khoa-2026-01-L48-TL","homework":"B2-khoa-2026-01-L48-VN"},{"classwork":"B2-khoa-2026-01-L49-TL","homework":"B2-khoa-2026-01-L49-VN"},{"classwork":"B2-khoa-2026-01-L50-TL","homework":"B2-khoa-2026-01-L50-VN"},{"classwork":"B2-khoa-2026-01-L51-TL","homework":"B2-khoa-2026-01-L51-VN"},{"classwork":"B2-khoa-2026-01-L52-TL","homework":"B2-khoa-2026-01-L52-VN"},{"classwork":"B2-khoa-2026-01-L53-TL","homework":"B2-khoa-2026-01-L53-VN"},{"classwork":"B2-khoa-2026-01-L54-TL","homework":"B2-khoa-2026-01-L54-VN"},{"classwork":"B2-khoa-2026-01-L55-TL","homework":"B2-khoa-2026-01-L55-VN"},{"classwork":"B2-khoa-2026-01-L56-TL","homework":"B2-khoa-2026-01-L56-VN"},{"classwork":"B2-khoa-2026-01-L57-TL","homework":"B2-khoa-2026-01-L57-VN"},{"classwork":"B2-khoa-2026-01-L58-TL","homework":"B2-khoa-2026-01-L58-VN"},{"classwork":"B2-khoa-2026-01-L59-TL","homework":"B2-khoa-2026-01-L59-VN"},{"classwork":"B2-khoa-2026-01-L60-TL","homework":"B2-khoa-2026-01-L60-VN"}]',ARRAY['B01','B02','B03','B04','B05','B06','B07','B08','B09','B10','B11','B12','B13','B14','B15']),
 ('C','[{"classwork":"C1-khoa-2026-01-L01-TL","homework":"C1-khoa-2026-01-L01-VN"},{"classwork":"C1-khoa-2026-01-L02-TL","homework":"C1-khoa-2026-01-L02-VN"},{"classwork":"C1-khoa-2026-01-L03-TL","homework":"C1-khoa-2026-01-L03-VN"},{"classwork":"C1-khoa-2026-01-L04-TL","homework":"C1-khoa-2026-01-L04-VN"},{"classwork":"C1-khoa-2026-01-L05-TL","homework":"C1-khoa-2026-01-L05-VN"},{"classwork":"C1-khoa-2026-01-L06-TL","homework":"C1-khoa-2026-01-L06-VN"},{"classwork":"C1-khoa-2026-01-L07-TL","homework":"C1-khoa-2026-01-L07-VN"},{"classwork":"C1-khoa-2026-01-L08-TL","homework":"C1-khoa-2026-01-L08-VN"},{"classwork":"C1-khoa-2026-01-L09-TL","homework":"C1-khoa-2026-01-L09-VN"},{"classwork":"C1-khoa-2026-01-L10-TL","homework":"C1-khoa-2026-01-L10-VN"},{"classwork":"C1-khoa-2026-01-L13-TL","homework":"C1-khoa-2026-01-L13-VN"},{"classwork":"C1-khoa-2026-01-L14-TL","homework":"C1-khoa-2026-01-L14-VN"},{"classwork":"C1-khoa-2026-01-L15-TL","homework":"C1-khoa-2026-01-L15-VN"},{"classwork":"C1-khoa-2026-01-L17-TL","homework":"C1-khoa-2026-01-L17-VN"},{"classwork":"C1-khoa-2026-01-L18-TL","homework":"C1-khoa-2026-01-L18-VN"},{"classwork":"C1-khoa-2026-01-L19-TL","homework":"C1-khoa-2026-01-L19-VN"},{"classwork":"C1-khoa-2026-01-L20-TL","homework":"C1-khoa-2026-01-L20-VN"},{"classwork":"C1-khoa-2026-01-L21-TL","homework":"C1-khoa-2026-01-L21-VN"},{"classwork":"C1-khoa-2026-01-L22-TL","homework":"C1-khoa-2026-01-L22-VN"},{"classwork":"C1-khoa-2026-01-L23-TL","homework":"C1-khoa-2026-01-L23-VN"},{"classwork":"C1-khoa-2026-01-L24-TL","homework":"C1-khoa-2026-01-L24-VN"},{"classwork":"C1-khoa-2026-01-L31-TL","homework":"C1-khoa-2026-01-L31-VN"},{"classwork":"C1-khoa-2026-01-L25-TL","homework":"C1-khoa-2026-01-L25-VN"},{"classwork":"C1-khoa-2026-01-L26-TL","homework":"C1-khoa-2026-01-L26-VN"},{"classwork":"C1-khoa-2026-01-L27-TL","homework":"C1-khoa-2026-01-L27-VN"},{"classwork":"C1-khoa-2026-01-L28-TL","homework":"C1-khoa-2026-01-L28-VN"},{"classwork":"C1-khoa-2026-01-L29-TL","homework":"C1-khoa-2026-01-L29-VN"},{"classwork":"C1-khoa-2026-01-L33-TL","homework":"C1-khoa-2026-01-L33-VN"},{"classwork":"C1-khoa-2026-01-L34-TL","homework":"C1-khoa-2026-01-L34-VN"},{"classwork":"C1-khoa-2026-01-L37-TL","homework":"C1-khoa-2026-01-L37-VN"},{"classwork":"C1-khoa-2026-01-L38-TL","homework":"C1-khoa-2026-01-L38-VN"},{"classwork":"C1-khoa-2026-01-L39-TL","homework":"C1-khoa-2026-01-L39-VN"},{"classwork":"C1-khoa-2026-01-L41-TL","homework":"C1-khoa-2026-01-L41-VN"},{"classwork":"C1-khoa-2026-01-L42-TL","homework":"C1-khoa-2026-01-L42-VN"},{"classwork":"C1-khoa-2026-01-L43-TL","homework":"C1-khoa-2026-01-L43-VN"},{"classwork":"C1-khoa-2026-01-L44-TL","homework":"C1-khoa-2026-01-L44-VN"},{"classwork":"C1-khoa-2026-01-L45-TL","homework":"C1-khoa-2026-01-L45-VN"},{"classwork":"C1-khoa-2026-01-L46-TL","homework":"C1-khoa-2026-01-L46-VN"},{"classwork":"C1-khoa-2026-01-L48-TL","homework":"C1-khoa-2026-01-L48-VN"},{"classwork":"C1-khoa-2026-01-L49-TL","homework":"C1-khoa-2026-01-L49-VN"},{"classwork":"C1-khoa-2026-01-L50-TL","homework":"C1-khoa-2026-01-L50-VN"},{"classwork":"C1-khoa-2026-01-L51-TL","homework":"C1-khoa-2026-01-L51-VN"},{"classwork":"C1-khoa-2026-01-L52-TL","homework":"C1-khoa-2026-01-L52-VN"},{"classwork":"C1-khoa-2026-01-L53-TL","homework":"C1-khoa-2026-01-L53-VN"},{"classwork":"C1-khoa-2026-01-L55-TL","homework":"C1-khoa-2026-01-L55-VN"},{"classwork":"C1-khoa-2026-01-L56-TL","homework":"C1-khoa-2026-01-L56-VN"},{"classwork":"C1-khoa-2026-01-L57-TL","homework":"C1-khoa-2026-01-L57-VN"},{"classwork":"C1-khoa-2026-01-L60-TL","homework":"C1-khoa-2026-01-L60-VN"},{"classwork":"C1-khoa-2026-01-L61-TL","homework":"C1-khoa-2026-01-L61-VN"},{"classwork":"C1-khoa-2026-01-L62-TL","homework":"C1-khoa-2026-01-L62-VN"},{"classwork":"C1-khoa-2026-01-L63-TL","homework":"C1-khoa-2026-01-L63-VN"},{"classwork":"C1-khoa-2026-01-L65-TL","homework":"C1-khoa-2026-01-L65-VN"},{"classwork":"C1-khoa-2026-01-L70-TL","homework":"C1-khoa-2026-01-L70-VN"},{"classwork":"C1-khoa-2026-01-L67-TL","homework":"C1-khoa-2026-01-L67-VN"},{"classwork":"C1-khoa-2026-01-L68-TL","homework":"C1-khoa-2026-01-L68-VN"},{"classwork":"C1-khoa-2026-01-L72-TL","homework":"C1-khoa-2026-01-L72-VN"},{"classwork":"C1-khoa-2026-01-L73-TL","homework":"C1-khoa-2026-01-L73-VN"},{"classwork":"C1-khoa-2026-01-L76-TL","homework":"C1-khoa-2026-01-L76-VN"},{"classwork":"C1-khoa-2026-01-L77-TL","homework":"C1-khoa-2026-01-L77-VN"},{"classwork":"C1-khoa-2026-01-L78-TL","homework":"C1-khoa-2026-01-L78-VN"},{"classwork":"C1-khoa-2026-01-L79-TL","homework":"C1-khoa-2026-01-L79-VN"},{"classwork":"C1-khoa-2026-01-L80-TL","homework":"C1-khoa-2026-01-L80-VN"},{"classwork":"C1-khoa-2026-01-L81-TL","homework":"C1-khoa-2026-01-L81-VN"},{"classwork":"C1-khoa-2026-01-L84-TL","homework":"C1-khoa-2026-01-L84-VN"},{"classwork":"C1-khoa-2026-01-L85-TL","homework":"C1-khoa-2026-01-L85-VN"},{"classwork":"C1-khoa-2026-01-L87-TL","homework":"C1-khoa-2026-01-L87-VN"},{"classwork":"C1-khoa-2026-01-L89-TL","homework":"C1-khoa-2026-01-L89-VN"},{"classwork":"C1-khoa-2026-01-L90-TL","homework":"C1-khoa-2026-01-L90-VN"},{"classwork":"C1-khoa-2026-01-L92-TL","homework":"C1-khoa-2026-01-L92-VN"},{"classwork":"C1-khoa-2026-01-L93-TL","homework":"C1-khoa-2026-01-L93-VN"},{"classwork":"C1-khoa-2026-01-L96-TL","homework":"C1-khoa-2026-01-L96-VN"}]',ARRAY['C01','C02','C03','C04','C05','C06','C07','C08','C09','C10','C11','C12','C13','D01','D02','D03','D04','D05','D06','D07']);
CREATE TABLE csat_internal.course_programs(code text PRIMARY KEY, modules text[] NOT NULL);
INSERT INTO csat_internal.course_programs VALUES
 ('A1','{A1}'),('A2','{A2}'),('B','{B}'),('C','{C}'),('A1B','{A1,B}'),('A2B','{A2,B}'),('BC','{B,C}');
CREATE TABLE csat_internal.class_courses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), class_id uuid NOT NULL REFERENCES public.classes ON DELETE CASCADE,
 code text, started date NOT NULL, closed timestamptz, catalog jsonb NOT NULL,
 topics text[] NOT NULL, snapshot jsonb, actor uuid, reason text NOT NULL
);
CREATE UNIQUE INDEX one_current_course ON csat_internal.class_courses(class_id) WHERE closed IS NULL;
ALTER TABLE csat_internal.class_courses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.class_courses,csat_internal.course_modules,csat_internal.course_programs FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION csat_internal.course_catalog(p_code text) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('version',1,'modules',p.modules,
  'topics',ARRAY(SELECT DISTINCT unnest(m.topics) AS ref FROM csat_internal.course_modules m WHERE m.module=ANY(p.modules) ORDER BY ref),
  'lessons',(SELECT jsonb_agg(jsonb_build_object('module',m.module,'number',l.n)||l.item ORDER BY array_position(p.modules,m.module),l.n)
   FROM csat_internal.course_modules m CROSS JOIN LATERAL jsonb_array_elements(m.lessons) WITH ORDINALITY l(item,n) WHERE m.module=ANY(p.modules)))
 FROM csat_internal.course_programs p WHERE p.code=p_code
$$;
REVOKE ALL ON FUNCTION csat_internal.course_catalog(text) FROM PUBLIC;

-- Reuse the existing writer for the published curriculum and its idempotency check.
ALTER FUNCTION public.create_class_with_learning(jsonb,uuid) SET SCHEMA csat_internal;
REVOKE ALL ON FUNCTION csat_internal.create_class_with_learning(jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.create_class_with_learning(p_data jsonb,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE code text:=p_data->>'program_code'; typ text:=p_data->>'class_type'; cat jsonb; result jsonb; cid uuid;
BEGIN
 PERFORM csat_internal.require_admin();
 cat:=csat_internal.course_catalog(code);
 IF cat IS NULL OR coalesce(typ,'') NOT IN ('Thông thường','Chủ lực','Kèm riêng') OR p_data ? 'source_parts' THEN
  RAISE EXCEPTION 'Chọn loại lớp và chương trình hợp lệ.' USING ERRCODE='22023';
 END IF;
 -- Keep the original request fields for replay detection even when two tracks share a textbook.
 result:=csat_internal.create_class_with_learning(p_data||jsonb_build_object('program_code',
  CASE code WHEN 'A1' THEN 'A' WHEN 'A2' THEN 'A' WHEN 'A1B' THEN 'AB' WHEN 'A2B' THEN 'AB' ELSE code END,
  'course_code',code,'course_kind',typ),p_request_id);
 cid:=(result->>'class_id')::uuid;
 IF NOT EXISTS(SELECT FROM csat_internal.class_courses WHERE class_id=cid) THEN
  UPDATE public.classes SET class_type=typ,program_code=code WHERE class_id=cid;
  UPDATE public.class_program_history SET new_code=code WHERE class_id=cid AND revision=1;
  INSERT INTO csat_internal.class_courses(class_id,code,started,catalog,topics,actor,reason)
   SELECT cid,code,start_date,cat,ARRAY(SELECT jsonb_array_elements_text(cat->'topics')),auth.uid(),'Mở lớp'
   FROM public.classes WHERE class_id=cid;
 END IF;
 RETURN result;
END $$;

CREATE TABLE csat_internal.course_baselines(
 course_id uuid REFERENCES csat_internal.class_courses ON DELETE CASCADE,
 student_id uuid REFERENCES public.students ON DELETE CASCADE,
 topics text[] NOT NULL, actor uuid NOT NULL, checked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(course_id,student_id)
);
ALTER TABLE csat_internal.course_baselines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON csat_internal.course_baselines FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.parent_courses(p_student uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF csat_internal.family_access(p_student)->>'state' IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Không có quyền xem hồ sơ.' USING ERRCODE='42501';
 END IF;
 RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',h.id,'name',c.name,'type',coalesce(h.snapshot->>'type',c.class_type),
   'code',h.code,'started',h.started,'closed',h.closed,'taught',h.snapshot->'taught','baseline',b.topics,
   'marks',(SELECT jsonb_object_agg(r->>'ref',r->'body'->>'level') FROM jsonb_array_elements(h.snapshot->'progress') r
    WHERE r->>'kind'='assessment' AND r->>'student_id'=p_student::text AND h.snapshot->'taught' ? (r->>'ref')
     AND EXISTS(SELECT FROM jsonb_array_elements(h.snapshot->'progress') t WHERE t->>'kind'='topic' AND t->>'ref'=r->>'ref'
       AND t->>'revision'=r->'body'->>'topic_revision')))
   ORDER BY h.closed DESC NULLS FIRST),'[]')
  FROM csat_internal.class_courses h JOIN public.classes c USING(class_id)
  LEFT JOIN csat_internal.course_baselines b ON b.course_id=h.id AND b.student_id=p_student
  WHERE (h.closed IS NOT NULL AND h.snapshot->'students' ? p_student::text)
   OR (h.closed IS NULL AND c.status='active' AND EXISTS(SELECT FROM public.class_students_current s
    WHERE s.class_id=h.class_id AND s.student_id=p_student AND s.status='active')));
END $$;
REVOKE ALL ON FUNCTION public.parent_courses(uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.parent_courses(uuid) TO authenticated;

CREATE FUNCTION public.class_course(p_class uuid,p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
<<class_course>>
DECLARE c public.classes; cur csat_internal.class_courses; cat jsonb; action text:=p_input->>'action';
 code text:=p_input->>'code'; typ text:=p_input->>'type'; why text:=btrim(p_input->>'reason');
 refs text[]; taught text[]; sid uuid; plan jsonb; old_plan public.learning_records; prog text; tid uuid; foundation text[]; now_day date:=(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
 SELECT * INTO c FROM public.classes WHERE class_id=p_class FOR UPDATE;
 IF NOT FOUND OR (public.is_admin() IS NOT TRUE AND (public.is_current_class_tutor(p_class) IS NOT TRUE OR c.status<>'active')) THEN
  RAISE EXCEPTION 'Bạn không phụ trách lớp này.' USING ERRCODE='42501';
 END IF;
 SELECT * INTO cur FROM csat_internal.class_courses WHERE class_id=p_class AND closed IS NULL;
 SELECT ARRAY(SELECT ref FROM (SELECT DISTINCT ON (ref) * FROM csat_internal.learning_progress
   WHERE class_id=p_class AND kind='topic' ORDER BY ref,revision DESC) r WHERE published AND body->>'taught'='true' ORDER BY ref) INTO taught;
 IF action IN ('baseline','save_baseline') THEN
  sid:=(p_input->>'student')::uuid;
  IF NOT EXISTS(SELECT FROM public.class_students_current m JOIN public.students s USING(student_id)
    WHERE m.class_id=p_class AND m.student_id=sid AND m.status='active' AND s.is_deleted IS NOT TRUE)
   THEN RAISE EXCEPTION 'Học sinh không thuộc lớp.' USING ERRCODE='42501'; END IF;
  foundation:=ARRAY(SELECT DISTINCT x FROM csat_internal.course_modules m CROSS JOIN unnest(m.topics) x
    WHERE left(x,1)<left(cur.catalog->'topics'->>0,1) ORDER BY x);
  IF action='save_baseline' THEN
   IF cur.id IS NULL OR c.status<>'active' OR c.program_revision::text IS DISTINCT FROM p_input->>'revision'
    OR jsonb_typeof(p_input->'topics') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Vui lòng tải lại khóa học.' USING ERRCODE='40001'; END IF;
   refs:=ARRAY(SELECT DISTINCT jsonb_array_elements_text(p_input->'topics') AS ref ORDER BY ref);
   IF NOT refs <@ foundation THEN RAISE EXCEPTION 'Mã kiến thức nền không hợp lệ.' USING ERRCODE='22023'; END IF;
   INSERT INTO csat_internal.course_baselines VALUES(cur.id,sid,refs,auth.uid(),now())
    ON CONFLICT(course_id,student_id) DO UPDATE SET topics=excluded.topics,actor=excluded.actor,checked_at=excluded.checked_at;
   UPDATE public.classes SET program_revision=program_revision+1 WHERE class_id=p_class;
   c.program_revision:=c.program_revision+1;
  END IF;
  RETURN jsonb_build_object('revision',c.program_revision,'options',foundation,'selected',
   coalesce((SELECT topics FROM csat_internal.course_baselines WHERE course_id=cur.id AND student_id=sid),'{}'));
 END IF;
 IF action='preview' THEN
  cat:=csat_internal.course_catalog(code);
  RETURN jsonb_build_object('topics',cat->'topics','count',jsonb_array_length(cat->'lessons'),'taught',taught);
 END IF;
 IF action IS DISTINCT FROM 'read' THEN
  IF c.status<>'active' OR coalesce(action,'') NOT IN ('scope','configure','next','type') THEN RAISE EXCEPTION 'Thao tác không hợp lệ.' USING ERRCODE='22023'; END IF;
  IF c.program_revision::text IS DISTINCT FROM p_input->>'revision' THEN RAISE EXCEPTION 'Lớp vừa thay đổi. Hãy tải lại.' USING ERRCODE='40001'; END IF;
  IF action='scope' THEN
   IF cur.id IS NULL OR jsonb_typeof(p_input->'topics') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Cần xác nhận chương trình.' USING ERRCODE='22023'; END IF;
   refs:=ARRAY(SELECT DISTINCT jsonb_array_elements_text(p_input->'topics') AS ref ORDER BY ref);
   IF EXISTS(SELECT FROM unnest(refs) x WHERE x IS NULL OR NOT EXISTS(SELECT FROM csat_internal.course_modules m WHERE x=ANY(m.topics))) THEN
    RAISE EXCEPTION 'Mã kiến thức không hợp lệ.' USING ERRCODE='22023';
   END IF;
   UPDATE csat_internal.class_courses SET topics=refs WHERE id=cur.id;
   code:=c.program_code;typ:=c.class_type;why:='Cập nhật phạm vi kiến thức';
  ELSE
   IF coalesce(length(why),0) NOT BETWEEN 5 AND 500 OR coalesce(typ,'') NOT IN ('Thông thường','Chủ lực','Kèm riêng') THEN
    RAISE EXCEPTION 'Kiểm tra loại lớp và lý do thay đổi.' USING ERRCODE='22023';
   END IF;
   IF action='type' THEN code:=c.program_code;
   ELSE
    cat:=csat_internal.course_catalog(code);
    IF cat IS NULL THEN RAISE EXCEPTION 'Chọn chương trình hợp lệ.' USING ERRCODE='22023'; END IF;
    IF action='next' THEN
     IF public.is_admin() IS NOT TRUE OR cur.id IS NULL THEN RAISE EXCEPTION 'Chỉ quản trị viên được mở khóa tiếp theo.' USING ERRCODE='42501'; END IF;
     IF EXISTS(SELECT FROM csat_internal.tutor_publications WHERE class_id=p_class AND changes<>'[]') THEN
      RAISE EXCEPTION 'Còn bản nháp của gia sư. Hãy xử lý trước khi chuyển khóa.' USING ERRCODE='22023';
     END IF;
     UPDATE csat_internal.class_courses SET closed=now(),snapshot=jsonb_build_object(
      'taught',taught,'type',c.class_type,
      'plan',(SELECT published FROM public.learning_records WHERE class_id=p_class AND kind='class'),
      'students',ARRAY(SELECT student_id FROM public.class_students_current WHERE class_id=p_class AND status='active'),
      'sessions',ARRAY(SELECT session_id FROM public.sessions WHERE class_id=p_class AND date BETWEEN cur.started AND now_day AND status='completed'
       AND NOT EXISTS(SELECT FROM csat_internal.class_courses h WHERE h.class_id=p_class AND h.snapshot->'sessions' ? sessions.session_id::text)),
      'reviews',ARRAY(SELECT review_id FROM public.student_reviews WHERE class_id=p_class AND created_at>=cur.started AND created_at<=now()
       AND NOT EXISTS(SELECT FROM csat_internal.class_courses h WHERE h.class_id=p_class AND h.snapshot->'reviews' ? student_reviews.review_id::text)),
      'progress',(SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT DISTINCT ON(student_id,kind,ref) * FROM csat_internal.learning_progress
       WHERE class_id=p_class ORDER BY student_id,kind,ref,revision DESC) r WHERE published))
     WHERE id=cur.id;
     -- Append private revisions so old marks stay auditable without counting as new work.
     INSERT INTO csat_internal.learning_progress(class_id,student_id,kind,ref,revision,published,body,actor)
      SELECT p_class,student_id,kind,ref,revision+1,false,body,auth.uid() FROM
       (SELECT DISTINCT ON(student_id,kind,ref) * FROM csat_internal.learning_progress WHERE class_id=p_class ORDER BY student_id,kind,ref,revision DESC) r WHERE published;
     UPDATE csat_internal.tutor_publications SET version=version+1 WHERE class_id=p_class;
     UPDATE csat_internal.topic_modes SET manual=false WHERE class_id=p_class;
     SELECT * INTO old_plan FROM public.learning_records WHERE class_id=p_class AND kind='class' FOR UPDATE;
     IF old_plan.draft IS DISTINCT FROM old_plan.published AND old_plan.draft IS NOT NULL THEN
      RAISE EXCEPTION 'Hãy xử lý bản nháp giáo án trước khi chuyển khóa.' USING ERRCODE='22023';
     END IF;
     prog:=CASE code WHEN 'C' THEN 'advanced' WHEN 'BC' THEN 'custom' ELSE 'basic' END;
     SELECT template_id INTO tid FROM public.learning_defaults WHERE program=prog AND prog<>'custom';
     plan:=jsonb_build_object('goal','','focus_tags','[]'::jsonb,'next_step','','stage_index',NULL,'title','','content','','continuation','',
       'program',prog,'format',coalesce(old_plan.published->>'format','group'),'template_id',tid,
       'curriculum',jsonb_build_object('parts',CASE WHEN code IN ('A1','A2') THEN '["A"]'::jsonb WHEN code='B' THEN '["B"]'::jsonb ELSE '["A","B"]'::jsonb END,
       'excluded_stage_ids','[]'::jsonb,'excluded_topic_codes','[]'::jsonb,'current_stage_id',NULL));
     IF code='BC' THEN plan:=plan||jsonb_build_object('source_parts','["B","C"]'::jsonb); END IF;
     PERFORM public.save_learning_record(p_class,'class',NULL,NULL,coalesce(old_plan.revision,0),plan,true);
    END IF;
    refs:=ARRAY(SELECT jsonb_array_elements_text(cat->'topics'));
    IF cur.id IS NULL OR action='next' THEN
     INSERT INTO csat_internal.class_courses(class_id,code,started,catalog,topics,actor,reason)
     VALUES(p_class,code,CASE WHEN action='next' THEN now_day ELSE coalesce(c.start_date,now_day) END,cat,refs,auth.uid(),why);
    ELSIF code IS DISTINCT FROM cur.code THEN
     UPDATE csat_internal.class_courses SET code=class_course.code,catalog=cat,
      topics=ARRAY(SELECT DISTINCT x FROM unnest(refs||cur.topics) x WHERE
       (x=ANY(refs) AND (NOT (cur.catalog->'topics' ? x) OR x=ANY(cur.topics))) OR
       (x=ANY(cur.topics) AND NOT (cur.catalog->'topics' ? x)) ORDER BY x)
     WHERE id=cur.id;
    END IF;
   END IF;
  END IF;
  UPDATE public.classes SET class_type=typ,program_code=code,program_revision=program_revision+1 WHERE class_id=p_class;
  INSERT INTO public.class_program_history(class_id,old_code,new_code,revision,reason,actor_id)
   VALUES(p_class,c.program_code,code,c.program_revision+1,why,auth.uid());
  RETURN public.class_course(p_class,'{"action":"read"}');
 END IF;
 RETURN jsonb_build_object('type',c.class_type,'code',c.program_code,'revision',c.program_revision,'id',cur.id,
  'topics',cur.topics,'defaults',cur.catalog->'topics','started',cur.started,'count',jsonb_array_length(cur.catalog->'lessons'),
  'history',coalesce((SELECT jsonb_agg(jsonb_build_object('code',h.code,'started',h.started,'closed',h.closed,
   'topics',h.topics,'taught',h.snapshot->'taught','sessions',jsonb_array_length(h.snapshot->'sessions'),'reviews',jsonb_array_length(h.snapshot->'reviews')) ORDER BY h.closed DESC)
   FROM csat_internal.class_courses h WHERE h.class_id=p_class AND h.closed IS NOT NULL),'[]'));
END $$;
REVOKE ALL ON FUNCTION public.class_course(uuid,jsonb),public.create_class_with_learning(jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.class_course(uuid,jsonb),public.create_class_with_learning(jsonb,uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_class_program(uuid,text,integer,text) FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO csat_internal.schema_migrations(version) VALUES('20261225_68');
NOTIFY pgrst,'reload schema';
COMMIT;
