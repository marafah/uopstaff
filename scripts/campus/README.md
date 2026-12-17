# قراءة مواقع الجامعة من جهاز داخل الجامعة

منذ 10/12/2026 ترفض خوادم الجامعة (www.uop.edu.jo و edugate.uop.edu.jo) الاتصال من الشبكات السحابية الكبيرة:
GitHub و Cloudflare و Google و Amazon (فُحصت بين 15 و17/12/2026)، ولا ترفض الشبكات العادية. لذلك صار الجزء الذي يقرأ
مواقع الجامعة (المهمة `fetch`) يعمل على جهاز داخل الجامعة، ويبقى الحفظ على GitHub كما كان، في: `update-data.yml`
(كل ساعة)، و`update-course-desc.yml`، و`update-finance.yml`، و`regulations-watch.yml`، و`update-research.yml` (خفيف من الأحد إلى الخميس، وكامل يومَي الجمعة والسبت؛
بدون SERPAPI_KEY يقرأ Google Scholar لـ40 باحثاً فقط في كل دورة، فلا يُثقل شبكة الجامعة).
يعمل الجهاز مهمة واحدة في كل مرة، والباقي ينتظر دوره.

- الجهاز يقرأ فقط، ولا يكتب في المستودع: صلاحيته `contents: read`. يرسل الملفات التي تغيّرت فقط
  (`scripts/campus/snap.py`)، وجهاز GitHub هو الذي يحفظها.
- لا توجد في المستودع مهام تعمل على طلبات الدمج (pull_request)، فلا يستطيع أحد من خارجه تشغيل شيء على الجهاز.
- لا يحتاج صلاحية مسؤول (Administrator).
- إذا كان الجهاز مطفأً، تنتظر الدورة حتى يعود، وتبقى البيانات المنشورة كما هي.

## التركيب (مرة واحدة، نحو 10 دقائق)

1. **Python 3.12** (حتى لو كان على الجهاز Python أقدم، فهو لا يكفي لهذه الحزم ويبقى كما هو): نزّل Python 3.12 لـ Windows (64-bit) من <https://www.python.org/downloads/windows/>.
   في أول شاشة من المثبّت فعّل **Add python.exe to PATH**، وألغِ **Use admin privileges when installing py.exe**،
   ثم اختر **Install Now**. هذا التثبيت لحسابك فقط ولا يطلب صلاحية مسؤول.
2. **البرنامج المشغّل (Runner)**: افتح
   <https://github.com/marafah/uopstaff/settings/actions/runners/new?arch=x64&os=win>.
   - انسخ أوامر **Download** إلى PowerShell، بعد تغيير المجلد `C:\actions-runner` إلى `$HOME\actions-runner`
     (يحتاج جذر `C:\` صلاحية مسؤول).
   - ثم شغّل أمر **Configure** (`./config.cmd --url … --token …`). الرمز في الأمر خاص بك ويُستعمل مرة واحدة،
     فلا ترسله لأحد. أجب عن الأسئلة هكذا:
     - runner group: اضغط Enter.
     - name: `uop-campus-pc`
     - labels: `uop-campus`
     - work folder: اضغط Enter.
     - run as service: **N** (لأن التشغيل كخدمة يحتاج صلاحية مسؤول).
3. **التشغيل التلقائي**: اضغط Win+R واكتب `shell:startup`. في المجلد الذي يفتح أنشئ اختصاراً
   (New → Shortcut) إلى `%USERPROFILE%\actions-runner\run.cmd`.
4. **التشغيل الآن**: افتح `run.cmd`. عندما تظهر عبارة **Listening for Jobs** يكون جاهزاً، فصغّر النافذة ولا تغلقها.

يعمل البرنامج ما دام حسابك مفتوحاً على الجهاز (القفل لا يوقفه). إذا أُعيد تشغيل الجهاز، يبدأ وحده بعد الدخول إلى الحساب.

## الإزالة

افتح <https://github.com/marafah/uopstaff/settings/actions/runners> ثم **Remove**، واحذف المجلد `actions-runner`
والاختصار من `shell:startup`.
