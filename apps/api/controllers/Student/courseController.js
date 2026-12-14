const Course = require("../../models/student/Course.js");
const Wishlist = require("../../models/shared/Wishlist.js");
const Enrollment = require("../../models/student/Enrollment.js");
const Quiz = require("../../models/student/Quiz.js");
const QuizResult = require("../../models/student/QuizResult.js");
const Progress = require("../../models/student/CourseProgress.js");
const Profile = require("../../models/shared/Profile.js");
const Notification = require("../../models/shared/Notification.js");
const Student = require("../../models/student/Student.js");
const Review = require("../../models/shared/Review.js");
const { validatePassword } = require("../../utils/validatePassword.js");
const Payment =require("../../models/shared/Payment.js");
const Instructor =require("../../models/instructor/Instructor.js");
const StudentCourseProgress = require("../../models/student/StudentCourseProgress.js");
const { getSetting } = require("../../services/configService.js");
const { createCoursePaymentKey } = require("../../services/paymentIdempotency.js");
const razorpay = require("../../config/razorpay.js");
const crypto = require("crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const escapePdfText = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");

const buildCertificatePdf = ({ studentName, courseTitle, issuedAt, certificateId }) => {
  const issuedLabel = new Date(issuedAt || Date.now()).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
  const content = [
    "q",
    "0.545 0.227 0.157 RG",
    "6 w",
    "24 24 744 564 re S",
    "0.98 0.961 0.933 rg",
    "36 36 720 540 re f",
    "Q",
    "BT /F2 18 Tf 0.545 0.227 0.157 rg 258 520 Td (BANDHAN ACADEMY) Tj ET",
    "BT /F2 40 Tf 0.102 0.086 0.071 rg 185 435 Td (Certificate of Completion) Tj ET",
    "BT /F1 17 Tf 0.420 0.384 0.353 rg 284 380 Td (This certifies that) Tj ET",
    `BT /F2 30 Tf 0.392 0.157 0.110 rg 180 325 Td (${escapePdfText(studentName)}) Tj ET`,
    "0.545 0.227 0.157 RG 1 w 150 307 m 642 307 l S",
    "BT /F1 17 Tf 0.420 0.384 0.353 rg 198 268 Td (has successfully completed the course) Tj ET",
    `BT /F2 25 Tf 0.102 0.086 0.071 rg 145 220 Td (${escapePdfText(courseTitle)}) Tj ET`,
    `BT /F1 13 Tf 0.420 0.384 0.353 rg 64 92 Td (Issued: ${escapePdfText(issuedLabel)}) Tj ET`,
    `BT /F1 10 Tf 0.420 0.384 0.353 rg 510 92 Td (Certificate ID: ${escapePdfText(certificateId)}) Tj ET`
  ].join("\n");

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${Buffer.byteLength(content, "utf8")} >>\nstream\n${content}\nendstream`
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets[index + 1] = Buffer.byteLength(pdf, "utf8");
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
};

const getStudentLessonQuizMetadata = (lesson, standaloneQuizId = null) => {
  const mcqQuestionCount = lesson?.mcqData?.questions?.length || 0;
  const embeddedQuizQuestionCount = lesson?.quiz?.questions?.length || 0;
  const hasQuiz = Boolean(
    standaloneQuizId ||
    embeddedQuizQuestionCount ||
    mcqQuestionCount ||
    lesson?.type === "quiz" ||
    lesson?.type === "mcq"
  );

  return {
    mcqData: mcqQuestionCount
      ? {
          duration: lesson.mcqData?.duration || null,
          passingScore: lesson.mcqData?.passingScore || null,
          questionCount: mcqQuestionCount
        }
      : null,
    quiz: embeddedQuizQuestionCount
      ? {
          _id: lesson.quiz?._id || null,
          title: lesson.quiz?.title || lesson.title || "Lesson quiz",
          description: lesson.quiz?.description || "",
          passingMarks: lesson.quiz?.passingMarks || 50,
          maxAttempts: lesson.quiz?.maxAttempts || 1,
          status: lesson.quiz?.status || "draft",
          questionCount: embeddedQuizQuestionCount
        }
      : null,
    quizId:
      standaloneQuizId ||
      lesson?.quiz?._id ||
      (mcqQuestionCount ? lesson?._id : null),
    hasQuiz
  };
};

const syncCourseProgress = async ({ enrollment, course, studentId }) => {
  const lessonIds = new Set(
    (course.modules || []).flatMap((module) =>
      (module.lessons || []).map((lesson) => String(lesson._id))
    )
  );
  const completedIds = new Set(
    (enrollment.completedLessons || [])
      .map((item) => String(item.lessonId))
      .filter((lessonId) => lessonIds.has(lessonId))
  );
  const totalLessons = lessonIds.size;
  enrollment.progressPercentage = totalLessons
    ? Math.min(100, Math.round((completedIds.size / totalLessons) * 100))
    : 0;

  if (enrollment.progressPercentage >= 100) {
    enrollment.status = "completed";
    enrollment.completedAt = enrollment.completedAt || new Date();
  } else if (enrollment.status === "completed") {
    enrollment.status = "active";
    enrollment.completedAt = null;
  }

  let progress = await Progress.findOne({ studentId, courseId: course._id });
  if (!progress) {
    progress = new Progress({ studentId, courseId: course._id });
  }
  progress.completedLessons = (enrollment.completedLessons || []).map((item) => ({
    lessonId: item.lessonId,
    completedAt: item.completedAt
  }));
  progress.currentModule = enrollment.currentModuleId || null;
  progress.currentLesson = enrollment.currentLessonId || null;
  progress.progressPercentage = enrollment.progressPercentage;
  progress.completed = enrollment.status === "completed";

  let certificate = null;
  if (progress.completed && course.certificate !== false) {
    const title = `${course.title} - Completion Certificate`;
    const legacyTitle = `${course.title} — Completion Certificate`;
    certificate = progress.certificates.find(
      (item) => item.title === title || item.title === legacyTitle
    ) || null;
    if (!certificate) {
      progress.certificates.push({ title, issuedAt: new Date() });
      certificate = progress.certificates[progress.certificates.length - 1];
    }
  }

  await progress.save();
  return certificate;
};

// ======== Register Student ========
exports.registerStudent =async(req,res)=>{
try{

const {
fullName,
email,
password
}=req.body;

if(
!fullName ||
!email ||
!password
){
return res.status(400)
.json({
success:false,
message:
"All fields required"
});
}

const passwordErrors = validatePassword(password);
if (passwordErrors.length > 0) {
return res.status(400).json({
success: false,
message: passwordErrors[0],
});
}

const existing=
await Student.findOne({
email:
email.toLowerCase()
});

if(existing){
return res.status(400)
.json({
success:false,
message:
"Student already exists"
});
}

const hashed=
await bcrypt.hash(
password,
10
);

const student=
await Student.create({

fullName,

email:
email.toLowerCase(),

password:
hashed

});

res.status(201)
.json({

success:true,

message:
"Student registered successfully",

student:{
_id:
student._id,

fullName:
student.fullName,

email:
student.email,

accountStatus:
student.accountStatus
}

});

}
catch(error){
  // console.error("Error in controllers/Student/courseController.js:", error);


res.status(500)
.json({
success:false,
message: "Server error"
});

}
};

// ======== Login Student ========
exports.loginStudent=async(req,res)=>{
try{

const {
email,
password
}=req.body;

if(
!email ||
!password
){
return res.status(400)
.json({
success:false,
message:
"Email and password required"
});
}

const student=
await Student.findOne({
email:
email.toLowerCase()
})
.select("+password");

if(!student){
return res.status(401)
.json({
success:false,
message:
"Invalid email or password"
});
}

const match=
await bcrypt.compare(
password,
student.password
);

if(!match){
return res.status(401)
.json({
success:false,
message:
"Invalid email or password"
});
}

const token=
jwt.sign(
{
id:
student._id,
role:
"student"
},
process.env.JWT_SECRET,
{
expiresIn:"7d"
}
);

res.status(200)
.json({

success:true,

message:
"Login successful",

token,

student:{

_id:
student._id,

fullName:
student.fullName,

email:
student.email,

profilePhoto:
student.profilePhoto,

enrolledCourses:
student.enrolledCourses.length,

wishlist:
student.wishlist.length
}

});

}
catch(error){
  // console.error("Error in controllers/Student/courseController.js:", error);


res.status(500)
.json({
success:false,
message: "Server error"
});

}
};

// ======= student -course markeplace=====
exports.getMarketplaceCourses = async (req, res) => {
  try {

    const {
      page = 1,
      limit = 12,
      search,
      category,
      level,
      minPrice,
      maxPrice,
      rating,
      sort
    } = req.query;

    const query = {
      status: "published",
      visibility: "public"
    };

    // Search
    if (search) {
      query.$or = [
        {
          title: {
            $regex: search,
            $options: "i"
          }
        },
        {
          subtitle: {
            $regex: search,
            $options: "i"
          }
        },
        {
          description: {
            $regex: search,
            $options: "i"
          }
        },
        {
          category: {
            $regex: search,
            $options: "i"
          }
        }
      ];
    }

    // Category
    if (category) {
      query.category = category;
    }

    // Level
    if (level) {
      query.level = level;
    }

    // Rating
    if (rating) {
      query.rating = {
        $gte: Number(rating)
      };
    }

    // Price
    if (minPrice || maxPrice) {

      query.$expr = {
        $and: []
      };

      if (minPrice) {
        query.$expr.$and.push({
          $gte: [
            {
              $ifNull: [
                "$pricing.finalPrice",
                "$price"
              ]
            },
            Number(minPrice)
          ]
        });
      }

      if (maxPrice) {
        query.$expr.$and.push({
          $lte: [
            {
              $ifNull: [
                "$pricing.finalPrice",
                "$price"
              ]
            },
            Number(maxPrice)
          ]
        });
      }
    }

    // Sorting
    let sortOption = {
      createdAt: -1
    };

    switch (sort) {

      case "popular":
        sortOption = {
          totalStudents: -1
        };
        break;

      case "rating":
        sortOption = {
          rating: -1
        };
        break;

      case "priceLow":
        sortOption = {
          "pricing.finalPrice": 1,
          price: 1
        };
        break;

      case "priceHigh":
        sortOption = {
          "pricing.finalPrice": -1,
          price: -1
        };
        break;

      case "newest":
        sortOption = {
          createdAt: -1
        };
        break;
    }

    const courses =
      await Course.find(query)

        .populate(
          "instructorId",
          "fullName profilePhoto headline"
        )

        .sort(sortOption)

        .skip(
          (Number(page) - 1) *
          Number(limit)
        )

        .limit(
          Number(limit)
        )

        .lean();

    const formattedCourses =
      courses.map(course => ({

        _id:
          course._id,

        thumbnail:
          course.thumbnail ||
          course.image ||
          "",

        category:
          course.category,

        title:
          course.title,

        subtitle:
          course.subtitle || "",

        instructor: {

          _id:
            course.instructorId?._id || null,

          fullName:
            course.instructorId?.fullName ||
            course.instructor ||
            "Unknown",

          profilePhoto:
            course.instructorId?.profilePhoto || "",

          headline:
            course.instructorId?.headline || ""
        },

        rating:
          course.rating || 0,

        totalReviews:
          course.totalReviews || 0,

        totalStudents:
          course.totalStudents || 0,

        level:
          course.level,

        language:
          course.language,

        duration:
          course.duration ||
          course.totalDuration ||
          course.estimatedDuration,

        totalLessons:
          course.totalLessons ||
          course.lessonsCount ||
          0,

        certificate:
          course.certificate || false,

        skills:
          course.skills || [],

        price:
          course.pricing?.finalPrice ??
          course.price ??
          0,

        oldPrice:
          course.pricing?.basePrice ??
          course.oldPrice ??
          0,

        discountPercentage:
          course.pricing?.discountPercentage ??
          0
      }));

    const totalCourses =
      await Course.countDocuments(
        query
      );

    const categories =
      await Course.distinct(
        "category",
        {
          status: "published",
          visibility: "public"
        }
      );

    return res.status(200).json({

      success: true,

      data: {

        courses:
          formattedCourses,

        filters: {

          categories,

          levels: [
            "Beginner",
            "Intermediate",
            "Advanced"
          ],

          durations: [
            "0-5 Hours",
            "5-20 Hours",
            "20+ Hours"
          ]
        },

        pagination: {

          currentPage:
            Number(page),

          totalPages:
            Math.ceil(
              totalCourses /
              Number(limit)
            ),

          totalCourses,

          hasNext:
            Number(page) <
            Math.ceil(
              totalCourses /
              Number(limit)
            ),

          hasPrev:
            Number(page) > 1
        }
      }
    });

  }
  catch (error) {

    console.log(error);

    return res.status(500).json({

      success: false,

      message:
        "Server error"
    });
  }
};


//     // Total Lessons
//     const totalLessons =
//       course.modules.reduce(
//         (sum, module) =>
//           sum +
//           (module.lessons?.length || 0),
//         0
//       );

//     // Total Duration
//     let totalDuration = 0;

//     course.modules.forEach(module => {
//       module.lessons.forEach(lesson => {
//         totalDuration +=
//           Number(
//             lesson.duration || 0
//           );
//       });
//     });

//     // Curriculum Format
//     const curriculum =
//       course.modules.map(module => ({

//         _id: module._id,

//         title: module.title,

//         totalLessons:
//           module.lessons.length,

//         duration:
//           module.lessons.reduce(
//             (a, l) =>
//               a +
//               Number(
//                 l.duration || 0
//               ),
//             0
//           ),

//         lessons:
//           module.lessons.map(
//             lesson => ({
//               _id: lesson._id,
//               title: lesson.title,
//               type: lesson.type,
//               duration:
//                 lesson.duration,
//               isPreview:
//                 lesson.isPreview ||
//                 false
//             })
//           )
//       }));

//     res.status(200).json({

//       success: true,

//       data: {

//         course: {

//           _id:
//             course._id,

//           title:
//             course.title,

//           subtitle:
//             course.subtitle || "",

//           category:
//             course.category,

//           topic:
//             course.topic || "",

//           description:
//             course.description,

//           thumbnail:
//             course.thumbnail ||
//             course.image ||
//             "",

//           trailerVideo:
//             course.trailerVideo ||
//             "",

//           level:
//             course.level,

//           language:
//             course.language,

//           rating:
//             course.rating || 0,

//           totalReviews:
//             course.totalReviews || 0,

//           totalStudents:
//             course.totalStudents || 0,

//           certificate:
//             course.certificate,

//           requirements:
//             course.requirements || [],

//           whatYouWillLearn:
//             course.whatYouWillLearn || [],

//           resources:
//             course.resources || []
//         },

//         instructor: {

//           _id:
//             course.instructorId?._id ||
//             null,

//           fullName:
//             course.instructorId?.fullName ||
//             course.instructor ||
//             "Unknown",

//           profilePhoto:
//             course.instructorId?.profilePhoto ||
//             "",

//           headline:
//             course.instructorId?.headline ||
//             "",

//           bio:
//             course.instructorId?.bio ||
//             ""
//         },

//         pricing: {
 
//   basePrice:
//     course.pricing?.basePrice ??
//     course.price ??
//     0,
 
//   finalPrice:
//     course.pricing?.finalPrice ??
//     course.price ??
//     0,
 
//   enableDiscount:
//     course.pricing?.enableDiscount ??
//     false,
 
//   discountPercentage:
//     course.pricing?.discountPercentage ??
//     0,
 
//   price:
//     course.pricing?.finalPrice ??
//     course.price ??
//     0,
 
//   oldPrice:
//     course.pricing?.basePrice ??
//     course.oldPrice ??
//     0
 
// },
 
// emi: {
 
//   enabled:
//     course.emi?.enabled ??
//     false,
 
//   plans:
//     course.emi?.plans ??
//     []
 
// },

//         includes: {

//           totalHours:
//             totalDuration,

//           downloadableResources:
//             course.resources
//               ?.length || 0,

//           certificate:
//             course.certificate,

//           lifetimeAccess:
//             true
//         },

//         stats: {

//           modules:
//             course.modules.length,

//           lessons:
//             totalLessons,

//           duration:
//             totalDuration
//         },

//         curriculum,

//         reviews,

//         relatedCourses:
//           relatedCourses.map(
//             c => ({
//               _id: c._id,
//               title: c.title,
//               thumbnail:
//                 c.thumbnail ||
//                 c.image ||
//                 "",
//               price:
//                 c.pricing
//                   ?.finalPrice ||
//                 c.price,
//               rating:
//                 c.rating,
//               totalStudents:
//                 c.totalStudents
//             })
//           ),

//         isEnrolled:
//           !!enrollment
//       }
//     });

//   }
//   catch (error) {
//   // console.error("Error in controllers/Student/courseController.js:", error);


//     res.status(500).json({
//       success: false,
//       message: "Server error"
//     });
//   }
// };
exports.getCourseDetails = async (req, res) => {

  try {

    // ================= COURSE =================

    const course =
      await Course.findOne({

        _id: req.params.courseId,

        $or: [

          {
            isPublished: true
          },

          {

            status: "published",

            visibility: "public"

          }

        ]

      })

        .populate(

          "instructorId",

          `
          fullName
          profilePhoto
          headline
          bio
          `
        );

    if (!course) {

      return res.status(404).json({

        success: false,

        message: "Course not found"

      });

    }

    // ================= ENROLLMENT =================

    let enrollment = null;

    if (req.user?.id) {

      enrollment =
        await Enrollment.findOne({

          studentId: req.user.id,

          courseId: course._id

        });

    }

    // ================= REVIEWS =================

    const reviews =
      await Review.find({

        courseId: course._id

      })

        .populate(

          "studentId",

          "fullName profilePhoto"

        )

        .sort({

          createdAt: -1

        });

    // ================= RELATED COURSES =================

    const relatedCourses =
      await Course.find({

        _id: {

          $ne: course._id

        },

        category:
          course.category,

        status: "published",

        visibility: "public"

      })

        .limit(4);

    // ================= STATS =================

    let totalLessons = 0;

    let totalDuration = 0;

    course.modules.forEach(module => {

      totalLessons +=
        module.lessons.length;

      module.lessons.forEach(lesson => {

        totalDuration +=
          Number(
            lesson.duration || 0
          );

      });

    });

    // ================= CURRICULUM =================

    const curriculum =
      course.modules.map(module => {

        const moduleUnlocked =
          enrollment
            ? enrollment.unlockedModules.some(
                item =>
                  item.toString() ===
                  module._id.toString()
              )
            : false;

        const lessons =
          module.lessons.map(lesson => {

            const completed =
              enrollment
                ? enrollment.completedLessons.some(
                    item =>
                      item.lessonId.toString() ===
                      lesson._id.toString()
                  )
                : false;

            const current =
              enrollment
                ? enrollment.currentLessonId?.toString() ===
                  lesson._id.toString()
                : false;

            return {

              _id:
                lesson._id,

              title:
                lesson.title,

              description:
                lesson.description,

              duration:
                lesson.duration,

              type:
                lesson.type,

              isPreview:
                lesson.isPreview ||

                false,

              completed,

              current,

              locked:
                !moduleUnlocked

            };

          });

        return {

          _id:
            module._id,

          title:
            module.title,

          order:
            module.order,

          locked:
            !moduleUnlocked,

          completed:
            enrollment
              ? enrollment.completedLessons.filter(
                  item =>
                    item.moduleId.toString() ===
                    module._id.toString()
                ).length ===
                module.lessons.length
              : false,

          totalLessons:
            module.lessons.length,

          duration:
            module.lessons.reduce(

              (sum, lesson) =>

                sum +

                Number(
                  lesson.duration || 0
                ),

              0

            ),

          lessons

        };

      });
    // ================= RESPONSE =================

    return res.status(200).json({

      success: true,

      data: {

        // ================= COURSE =================

        course: {

          _id:
            course._id,

          title:
            course.title,

          subtitle:
            course.subtitle || "",

          category:
            course.category,

          topic:
            course.topic || "",

          description:
            course.description || "",

          thumbnail:
            course.thumbnail ||
            course.image ||
            "",

          trailerVideo:
            course.trailerVideo || "",

          level:
            course.level,

          language:
            course.language,

          rating:
            course.rating || 0,

          totalReviews:
            course.totalReviews || 0,

          totalStudents:
            course.totalStudents || 0,

          certificate:
            course.certificate,

          requirements:
            course.requirements || [],

          whatYouWillLearn:
            course.whatYouWillLearn || [],

          resources:
            course.resources || []

        },

        // ================= INSTRUCTOR =================

        instructor: {

          _id:
            course.instructorId?._id || null,

          fullName:
            course.instructorId?.fullName ||
            course.instructor ||
            "Unknown",

          profilePhoto:
            course.instructorId?.profilePhoto || "",

          headline:
            course.instructorId?.headline || "",

          bio:
            course.instructorId?.bio || ""

        },

        // ================= PRICING =================

        pricing: {

          basePrice:
            course.pricing?.basePrice ??
            course.price ??
            0,

          finalPrice:
            course.pricing?.finalPrice ??
            course.price ??
            0,

          enableDiscount:
            course.pricing?.enableDiscount ??
            false,

          discountPercentage:
            course.pricing?.discountPercentage ??
            0,

          price:
            course.pricing?.finalPrice ??
            course.price ??
            0,

          oldPrice:
            course.pricing?.basePrice ??
            course.oldPrice ??
            0

        },

        // ================= EMI =================

        emi: {

          enabled:
            course.emi?.enabled ??
            false,

          plans:
            course.emi?.plans ??
            []

        },

        // ================= ENROLLMENT =================

        enrollment:

          enrollment ?

          {

            progressPercentage:
              enrollment.progressPercentage,

            currentModuleId:
              enrollment.currentModuleId,

            currentLessonId:
              enrollment.currentLessonId,

            unlockedModules:
              enrollment.unlockedModules,

            completedLessons:
              enrollment.completedLessons,

            status:
              enrollment.status,

            lastAccessedAt:
              enrollment.lastAccessedAt

          }

          :

          null,

        // ================= COURSE INFO =================

        includes: {

          totalHours:
            totalDuration,

          totalLessons,

          downloadableResources:
            course.resources?.length || 0,

          certificate:
            course.certificate,

          lifetimeAccess:
            true

        },

        // ================= STATS =================

        stats: {

          modules:
            course.modules.length,

          lessons:
            totalLessons,

          duration:
            totalDuration

        },

        // ================= CURRICULUM =================

        curriculum,

        // ================= REVIEWS =================

        reviews,

        // ================= RELATED =================

        relatedCourses:

          relatedCourses.map(item => ({

            _id:
              item._id,

            title:
              item.title,

            thumbnail:
              item.thumbnail ||
              item.image ||
              "",

            rating:
              item.rating ||

              0,

            totalStudents:
              item.totalStudents ||

              0,

            price:
              item.pricing?.finalPrice ??
              item.price ??
              0

          })),

        // ================= FLAGS =================

        isEnrolled:
          !!enrollment

      }

    });

  }

  catch (error) {

    console.log(error);

    res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};

exports.getStudentPageResources = async (req, res) => {
  try {
    const courses = await require("../../models/student/Course.js").find().select("category").lean();
    const uniqueCategories = ["All Topics", ...new Set(courses.map(c => c.category).filter(Boolean))];
    res.status(200).json({
      success: true,
      data: {
        categories: uniqueCategories,
        interests: ["UI/UX Design", "Development", "Marketing", "Data Science", "AI/ML", "Creative Writing"],
        cardTypes: [{ label: "Visa", value: "Visa" }, { label: "Mastercard", value: "Mastercard" }, { label: "Amex", value: "Amex" }],
        upiApps: ["Google Pay", "PhonePe", "Paytm", "Amazon Pay"],
        practiceSets: [
          { title: "UI/UX Aptitude Test", questions: 40, duration: "45 min", level: "Beginner" },
          { title: "Frontend Coding Drill", questions: 25, duration: "60 min", level: "Intermediate" },
          { title: "Marketing Case Quiz", questions: 30, duration: "35 min", level: "Beginner" },
        ],
        learningTracks: [
          "Design career roadmap",
          "Frontend developer path",
          "Business growth starter",
          "Productivity and focus",
        ],
      }
    });
  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);

    res.status(500).json({ success: false, message: "Server error" });
  }
};


// ========== checkout & payment ==========
exports.getCheckout = async (req, res) => {
  try {
    const { courseId } = req.params;

    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    const instructor = course.instructorId
      ? await Instructor.findById(course.instructorId)
      : null;

    const subtotal =
      course.pricing?.finalPrice || course.price || 0;

    const platformFee = subtotal > 0 ? await getSetting("platformFee") : 0;

    const gst = Math.round(subtotal * await getSetting("gstRate"));

    const total = subtotal + platformFee + gst;

    res.status(200).json({
      success: true,

      data: {

        course: {

          _id: course._id,

          title: course.title,

          thumbnail: course.thumbnail,

          category: course.category

        },

        instructor: instructor
          ? {

              _id: instructor._id,

              fullName: instructor.fullName,

              profilePhoto: instructor.profilePhoto

            }
          : null,

        pricing: {

          subtotal,

          platformFee,

          gst,

          total

        },

        emi: course.emi?.enabled
          ? course.emi
          : {

              enabled: false,

              plans: []

            }

      }

    });

  } catch (error) {
    res.status(500).json({

      success: false,

      message: "Server error"

    });

  }
};

// CREATE ORDER
exports.createOrder = async (req, res) => {

  try {

    const { courseId } = req.params;

    const { paymentMethod, emiMonths } = req.body;
    const storedPaymentMethod = ["card", "upi", "wallet", "netbanking", "emi"].includes(paymentMethod)
      ? paymentMethod
      : "pending";

    const course = await Course.findById(courseId);

    if (!course) {

      return res.status(404).json({

        success: false,

        message: "Course not found"

      });

    }

    const existingEnrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId,
    });
    if (existingEnrollment) {
      return res.status(409).json({ success: false, message: "You are already enrolled in this course" });
    }

    const idempotencyKey = createCoursePaymentKey(req.user.id, courseId);
    const existingPayment = await Payment.findOne({
      studentId: req.user.id,
      courseId,
      paymentFor: "course",
      idempotencyKey,
    });
    if (existingPayment) {
      if (existingPayment.status === "failed") {
        existingPayment.status = "created";
        existingPayment.transactionId = "";
        existingPayment.signature = "";
        await existingPayment.save();
      }
      if (["created", "pending", "completed"].includes(existingPayment.status)) {
        return res.status(200).json({
          success: true,
          message: "Existing payment order returned",
          data: {
            paymentId: existingPayment._id,
            orderId: existingPayment.orderId,
            amount: Math.round(Number(existingPayment.totalAmount) * 100),
            currency: existingPayment.currency || "INR",
            razorpayKey: process.env.RAZORPAY_KEY_ID,
            paymentMethod: existingPayment.paymentMethod,
            paymentStatus: existingPayment.status,
          },
        });
      }
      return res.status(409).json({ success: false, message: "This payment attempt cannot be reused" });
    }

    const subtotal =
      course.pricing?.finalPrice || course.price || 0;

    const platformFee = subtotal > 0 ? await getSetting("platformFee") : 0;

    const gst = Math.round(subtotal * await getSetting("gstRate"));

    const totalAmount = subtotal + platformFee + gst;

    let emiData = {

      enabled: false,

      months: 0,

      monthlyAmount: 0

    };

    if (paymentMethod === "emi") {

      if (!course.emi?.enabled || !Array.isArray(course.emi.plans) || course.emi.plans.length === 0) {
        return res.status(400).json({
          success: false,
          message: "EMI is not available for this course. Please choose card or UPI."
        });
      }

      const selectedPlan = course.emi.plans.find(
        (item) => item.months == emiMonths
      );

      if (!selectedPlan) {

        return res.status(400).json({

          success: false,

          message: "Invalid EMI Plan"

        });

      }

      emiData = {

        enabled: true,

        months: selectedPlan.months,

        monthlyAmount: selectedPlan.monthlyAmount

      };

    }

    if (!razorpay) {
      return res.status(503).json({ success: false, message: "Payment service not configured" });
    }

    const razorpayOrder = await razorpay.orders.create({
      amount: totalAmount * 100,
      currency: "INR",
      receipt: "REC-" + Date.now(),
      payment_capture: 1
    });

    let payment;
    let reusedPayment = false;
    try {
      payment = await Payment.create({
        studentId: req.user.id,
        courseId,
        paymentFor: "course",
        idempotencyKey,
        subtotal,
        platformFee,
        gst,
        totalAmount,
        paymentMethod: storedPaymentMethod,
        emi: emiData,
        paymentGateway: "razorpay",
        orderId: razorpayOrder.id,
        status: "created",
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      payment = await Payment.findOne({
        studentId: req.user.id,
        courseId,
        paymentFor: "course",
        idempotencyKey,
      });
      if (!payment) throw error;
      reusedPayment = true;
    }

    return res.status(reusedPayment ? 200 : 201).json({
      success: true,
      message: reusedPayment ? "Existing payment order returned" : "Order created successfully",
      data: {
        paymentId: payment._id,
        orderId: payment.orderId,
        amount: Math.round(Number(payment.totalAmount) * 100),
        currency: payment.currency || "INR",
        razorpayKey: process.env.RAZORPAY_KEY_ID,
        paymentMethod: payment.paymentMethod,
        paymentStatus: payment.status,
      }
    });

  } catch (error) {
    console.error("Course Razorpay order creation failed:", error?.error?.description || error?.message || error);

    res.status(500).json({

      success: false,

      message: "Unable to create the Razorpay order. Please try again shortly."

    });

  }

};


//       const alreadyEnrolled =
//         enrollment.courses.some(
//           id => id.toString() === payment.courseId.toString()
//         );

//       if (!alreadyEnrolled) {

//         enrollment.courses.push(payment.courseId);

//         await enrollment.save();

//       }

//     }

//     await Course.findByIdAndUpdate(
//       payment.courseId,
//       {
//         $inc: {
//           totalStudents: 1
//         }
//       }
//     );

//     res.status(200).json({
//       success: true,
//       message: "Payment Verified",
//       data: {
//         paymentId: payment._id,
//         transactionId: payment.transactionId,
//         status: payment.status
//       }
//     });

//   } catch (error) {
  // console.error("Error in controllers/Student/courseController.js:", error);


//     res.status(500).json({
//       success: false,
//       message: "Server error"
//     });

//   }
// };
exports.verifyPayment = async (req, res) => {
  let session;
  try {
    const { orderId, paymentId, signature } = req.body;
    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({ success: false, message: "All fields are required." });
    }

    const payment = await Payment.findOne({
      studentId: req.user.id,
      orderId,
      paymentFor: "course",
    });
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found" });
    if (payment.status === "completed" && payment.transactionId !== paymentId) {
      return res.status(409).json({ success: false, message: "This payment order was completed with another payment" });
    }

    let razorpayPayment = null;
    if (payment.status !== "completed") {
      if (!process.env.RAZORPAY_KEY_SECRET || !razorpay) {
        return res.status(503).json({ success: false, message: "Payment service not configured" });
      }

      const generatedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest("hex");
      const supplied = Buffer.from(String(signature));
      const expected = Buffer.from(generatedSignature);
      if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
        return res.status(400).json({ success: false, message: "Invalid payment signature." });
      }

      razorpayPayment = await razorpay.payments.fetch(paymentId);
      if (
        razorpayPayment.status !== "captured" ||
        String(razorpayPayment.order_id || "") !== String(orderId) ||
        Number(razorpayPayment.amount) !== Math.round(Number(payment.totalAmount) * 100)
      ) {
        return res.status(409).json({ success: false, message: "Payment is not captured for this course order" });
      }
    }

    let enrollment;
    let completedPayment;
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      completedPayment = await Payment.findOne({
        _id: payment._id,
        studentId: req.user.id,
        paymentFor: "course",
      }).session(session);
      if (!completedPayment) {
        throw Object.assign(new Error("Payment not found"), { statusCode: 404 });
      }
      if (
        completedPayment.status === "completed" &&
        completedPayment.transactionId !== paymentId
      ) {
        throw Object.assign(new Error("This payment order was completed with another payment"), { statusCode: 409 });
      }

      const course = await Course.findById(completedPayment.courseId).session(session);
      if (!course) throw Object.assign(new Error("Course not found"), { statusCode: 404 });

      if (completedPayment.status !== "completed") {
        completedPayment.status = "completed";
        completedPayment.transactionId = paymentId;
        completedPayment.signature = signature;
        completedPayment.paymentMethod = razorpayPayment.method || completedPayment.paymentMethod;
        completedPayment.cardType = razorpayPayment.card?.network || "";
        completedPayment.cardLast4 = razorpayPayment.card?.last4 || "";
        completedPayment.bank = razorpayPayment.bank || "";
        completedPayment.wallet = razorpayPayment.wallet || "";
        completedPayment.vpa = razorpayPayment.vpa || "";
        completedPayment.fee = razorpayPayment.fee || 0;
        completedPayment.tax = razorpayPayment.tax || 0;
        completedPayment.paidAt = new Date();
        await completedPayment.save({ session });
      }

      enrollment = await Enrollment.findOne({
        studentId: completedPayment.studentId,
        courseId: completedPayment.courseId,
      }).session(session);
      if (!enrollment) {
        const firstModule = course.modules?.[0] || null;
        const firstLesson = firstModule?.lessons?.[0] || null;
        [enrollment] = await Enrollment.create([{
          studentId: completedPayment.studentId,
          courseId: completedPayment.courseId,
          paymentId: completedPayment._id,
          progressPercentage: 0,
          currentModuleId: firstModule?._id || null,
          currentLessonId: firstLesson?._id || null,
          completedLessons: [],
          unlockedModules: firstModule ? [firstModule._id] : [],
          status: "active",
          lastAccessedAt: new Date(),
        }], { session });

        await Student.updateOne(
          { _id: completedPayment.studentId },
          { $addToSet: { enrolledCourses: completedPayment.courseId } },
          { session }
        );
        await Course.updateOne(
          { _id: completedPayment.courseId },
          { $inc: { totalStudents: 1 } },
          { session }
        );
      }
    });

    return res.status(200).json({
      success: true,
      message: "Payment verified successfully",
      paymentId: completedPayment._id,
      orderId: completedPayment.orderId,
      entityType: "course_payment",
      entityId: completedPayment.courseId,
      amount: completedPayment.totalAmount,
      currency: completedPayment.currency || "INR",
      paymentMethod: completedPayment.paymentMethod,
      paymentStatus: "paid",
      data: {
        paymentId: completedPayment._id,
        orderId: completedPayment.orderId,
        transactionId: completedPayment.transactionId,
        enrollmentId: enrollment._id,
        courseId: completedPayment.courseId,
        status: completedPayment.status,
        paymentStatus: "paid",
      },
    });
  } catch (error) {
    console.error("Course payment verification failed:", error);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : "Server error",
    });
  } finally {
    if (session) await session.endSession();
  }
};

// PAYMENT DETAILS
exports.getPayment = async (req, res) => {

  try {

    const payment = await Payment.findOne({
      _id: req.params.paymentId,
      studentId: req.user.id,
    })

      .populate({
        path: "courseId",
        select: "title thumbnail instructorId",
        populate: {
          path: "instructorId",
          select: "fullName profilePhoto"
        }
      })

      .populate(
        "studentId",
        "name email"
      );

    if (!payment) {

      return res.status(404).json({

        success: false,

        message: "Payment not found"

      });

    }

    const paymentStatus = payment.status === "completed"
      ? "paid"
      : payment.status === "created"
        ? "pending"
        : payment.status;

    res.status(200).json({

      success: true,

      paymentId: payment._id,

      orderId: payment.orderId,

      entityType: "course_payment",

      entityId: payment.courseId?._id || payment.courseId,

      amount: payment.totalAmount,

      currency: payment.currency || "INR",

      paymentMethod: payment.paymentMethod,

      paymentStatus,

      data: {
        ...payment.toObject(),
        paymentStatus,
      }

    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({

      success: false,

      message: "Server error"

    });

  }

};

// ========== wishlist =======
exports.addToWishlist =async(req,res)=>{

try{

const course=
await Course.findById(
req.params.courseId
);

if(!course){
return res.status(404).json({
success:false,
message:"Course not found"
});
}

const exists=
await Wishlist.findOne({

studentId:
req.user.id,

courseId:
req.params.courseId

});

if(exists){
return res.status(400).json({
success:false,
message:
"Already in wishlist"
});
}

const wishlist=
await Wishlist.create({

studentId:
req.user.id,

courseId:
req.params.courseId

});

res.status(201).json({

success:true,

message:
"Course added to wishlist",

data:wishlist

});

}
catch(error){
  // console.error("Error in controllers/Student/courseController.js:", error);


res.status(500).json({

success:false,
message: "Server error"

});

}
};

// REMOVE
exports.removeFromWishlist =async(req,res)=>{

try{

await Wishlist.findOneAndDelete({

studentId:
req.user.id,

courseId:
req.params.courseId

});

res.status(200).json({

success:true,

message:
"Course removed from wishlist"

});

}
catch(error){
  // console.error("Error in controllers/Student/courseController.js:", error);


res.status(500).json({

success:false,
message: "Server error"

});

}
};

// STATUS
exports.getWishlistStatus = async (req, res) => {
  try {
    const wishlistItem = await Wishlist.findOne({
      studentId: req.user.id,
      courseId: req.params.courseId,
    }).select("_id");

    return res.status(200).json({
      success: true,
      isWishlisted: Boolean(wishlistItem),
      wishlistId: wishlistItem?._id || null,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to check wishlist status" });
  }
};

// GET
exports.getWishlist = async (req, res) => {
  try {

    const wishlist =
      await Wishlist.find({

        studentId: req.user.id

      })
      .populate({
  path: "courseId",
  select: `
    title
    subtitle
    thumbnail
    image
    category
    level
    rating
    totalStudents
    price
    oldPrice
    pricing
    language
    certificate
    totalReviews
    skills
    instructorId
  `,
  populate: {
    path: "instructorId",
    select: "fullName profilePhoto"
  }
});

    const courses =
      wishlist
      .filter(
        item => item.courseId
      )
      .map(
        item => ({

          wishlistId:
            item._id,

          courseId:
            item.courseId._id,

          title:
            item.courseId.title,

          subtitle:
            item.courseId.subtitle || "",

          thumbnail:
            item.courseId.thumbnail ||
            item.courseId.image ||
            "",
            instructor:
          item.courseId.instructorId?.fullName || "Instructor",
 
           instructorProfile:
           item.courseId.instructorId?.profilePhoto || "",

          category:
            item.courseId.category,

          level:
            item.courseId.level,

          language:
            item.courseId.language || "English",

          rating:
            item.courseId.rating || 0,

          totalReviews:
            item.courseId.totalReviews || 0,

          totalStudents:
            item.courseId.totalStudents || 0,

          certificate:
            item.courseId.certificate || false,

          skills:
            item.courseId.skills || [],

          price:
            item.courseId.pricing?.finalPrice ??
            item.courseId.price ??
            0,

          oldPrice:
            item.courseId.pricing?.basePrice ??
            item.courseId.oldPrice ??
            item.courseId.price ??
            0,

          discountPercentage:
            item.courseId.pricing?.discountPercentage ??
            0
        })
      );

    res.status(200).json({

      success: true,

      count:
        courses.length,

      data:
        courses

    });

  }
  catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({

      success: false,

      message:
        "Server error"

    });
  }
};

//  ======== ENROLL COURSE ========
exports.enrollCourse = async (req, res) => {
  try {

    const course =
      await Course.findById(
        req.params.courseId
      );

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    const coursePrice = Number(course.pricing?.finalPrice ?? course.price ?? 0);
    if (coursePrice > 0) {
      return res.status(400).json({
        success: false,
        message: "Complete payment before enrolling in this paid course."
      });
    }

    // Atomic check-and-create: find existing enrollment or create new one
    const enrollment =
      await Enrollment.findOneAndUpdate(
        { studentId: req.user.id, courseId: course._id },
        {
          studentId: req.user.id,
          courseId: course._id,
          unlockedModules: [course.modules?.[0]?._id].filter(Boolean)
        },
        { new: true, upsert: true }
      );

    if (!enrollment) {
      return res.status(400).json({
        success: false,
        message: "Already enrolled"
      });
    }

    await Promise.all([
      Student.findByIdAndUpdate(req.user.id, { $addToSet: { enrolledCourses: course._id } }),
      Course.findByIdAndUpdate(course._id, { $inc: { totalStudents: 1 } })
    ]);

    const data =
      await Enrollment.findById(
        enrollment._id
      ).populate({
        path: "courseId",
        populate: { path: "instructorId", select: "fullName profilePhoto headline" }
      });

    res.status(201).json({
      success: true,
      message: "Course enrolled successfully",
      data
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

exports.getEnrollments = async (req, res) => {
  try {

    const enrollments = await Enrollment.find({
      studentId: req.user.id
    })
      .populate({
        path: "courseId",
        populate: {
          path: "instructorId",
          select: "fullName profilePhoto headline"
        }
      })
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: enrollments.length,
      data: enrollments
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

exports.getEnrollment = async (req, res) => {
  try {

    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId: req.params.courseId
    }).populate({
      path: "courseId",
      populate: {
        path: "instructorId",
        select: "fullName profilePhoto headline"
      }
    });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Enrollment not found"
      });
    }

    res.status(200).json({
      success: true,
      data: enrollment
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

exports.removeEnrollment =async (req, res) => {

  try {

    const enrollment =
      await Enrollment.findOneAndDelete({
        studentId: req.user.id,
        courseId: req.params.courseId
      });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message:
          "Enrollment not found"
      });
    }

    res.status(200).json({
      success: true,
      message:
        "Enrollment removed successfully"
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

// ======= STUDENT DASHBOARD PAGE ==========
exports.getStudentDashboard = async (req, res) => {
  try {

    const enrollments = await Enrollment.find({
      studentId: req.user.id
    })
      .populate({
        path: "courseId",
        populate: {
          path: "instructorId",
          select: "fullName profilePhoto headline"
        }
      });

    if (!enrollments.length) {

      return res.status(200).json({

        success: true,

        data: {

          totalCourses: 0,

          completedCourses: 0,

          inProgressCourses: 0,

          completionRate: 0,

          continueLearning: [],

          upcomingTasks: [],

          recentCourses: [],

          recommendedCourses: []

        }

      });

    }

    let completedCourses = 0;

    let inProgressCourses = 0;

    const continueLearning = [];

    const recentCourses = [];

    const upcomingTasks = [];

    // ================= LOOP =================

    for (const enrollment of enrollments) {

      const course = enrollment.courseId;

      if (!course) continue;

      if (enrollment.progressPercentage >= 100) {

        completedCourses++;

      } else {

        inProgressCourses++;

      }

      // ---------------- CURRENT MODULE ----------------

      const currentModule =
        (course.modules || []).find(
          (module) =>
            module._id.toString() ===
            enrollment.currentModuleId?.toString()
        );

      // ---------------- CURRENT LESSON ----------------

      let currentLesson = null;

      if (currentModule) {

        currentLesson =
          (currentModule.lessons || []).find(
            (lesson) =>
              lesson._id.toString() ===
              enrollment.currentLessonId?.toString()
          );

      }


      // ---------------- CONTINUE LEARNING ----------------

      continueLearning.push({

        _id: course._id,

        title: course.title,

        thumbnail:
          course.thumbnail ||
          course.image ||
          "",

        instructor: {
          _id: course.instructorId?._id || null,
          fullName: course.instructorId?.fullName || course.instructor || "Unknown",
          profilePhoto: course.instructorId?.profilePhoto || "",
          headline: course.instructorId?.headline || ""
        },

        progress:
          enrollment.progressPercentage,

        currentModuleId:
          enrollment.currentModuleId,

        currentLessonId:
          enrollment.currentLessonId,

        currentModule:
          currentModule?.title || "",

        currentLesson:
          currentLesson?.title || "",

        lastAccessedAt:
          enrollment.lastAccessedAt

      });

      // ---------------- RECENT ----------------


      recentCourses.push({

        _id: course._id,

        title: course.title,

        thumbnail:
          course.thumbnail ||
          course.image ||
          "",

        instructor: {
          _id: course.instructorId?._id || null,
          fullName: course.instructorId?.fullName || course.instructor || "Unknown",
          profilePhoto: course.instructorId?.profilePhoto || ""
        },

        progress:
          enrollment.progressPercentage

      });

      // ---------------- UPCOMING TASK ----------------

      if (currentModule && currentLesson) {

        upcomingTasks.push({

          courseId:
            course._id,

          courseTitle:
            course.title,

          moduleId:
            currentModule._id,

          moduleTitle:
            currentModule.title,

          lessonId:
            currentLesson._id,

          lessonTitle:
            currentLesson.title,

          lessonType:
            currentLesson.type,

          duration:
            currentLesson.duration,

          locked:
            false

        });

      }

    }

    // ================= COMPLETION =================

    const totalCourses =
      enrollments.length;

    const completionRate =
      totalCourses
        ? Math.round(
            (completedCourses /
              totalCourses) *
              100
          )
        : 0;

    // ================= RECOMMENDED =================

    const enrolledCourseIds = enrollments
      .filter((item) => item.courseId)
      .map((item) => item.courseId._id);

    const recommendedCourses =
      await Course.find({

        status: "published",

        visibility: "public",

        _id: {

          $nin: enrolledCourseIds
        }

      })

        .populate(
          "instructorId",
          "fullName profilePhoto headline"
        )

        .limit(6)
        .lean();

    // Normalize recommended courses for frontend
    const formattedRecommended = (recommendedCourses || []).map((c) => {
      const totalLectures = (c.modules || []).reduce(
        (sum, m) => sum + (m.lessons ? m.lessons.length : 0),
        0
      );

      return {
        _id: c._id,
        title: c.title,
        description: c.description || "",
        category: c.category || "Course",
        lectures: totalLectures ? `${totalLectures} Lectures` : "-",
        price: c.pricing?.finalPrice ?? c.price ?? 0,
        image: c.thumbnail || c.image || "",
        instructor: {
          _id: c.instructorId?._id || null,
          fullName: c.instructorId?.fullName || c.instructor || "Unknown",
          profilePhoto: c.instructorId?.profilePhoto || ""
        }
      };
    });

    // ================= RESPONSE =================

    res.status(200).json({

      success: true,

      data: {

        totalCourses,

        completedCourses,

        inProgressCourses,

        completionRate,

        continueLearning,

        recentCourses:
          recentCourses.reverse(),

        upcomingTasks,

        recommendedCourses: formattedRecommended

      }

    });

  } catch (error) {

    console.log(error);

    res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};

// ======= MY COURSES PAGE =========
exports.getMyCourses = async (req, res) => {
  try {
    let {
      page = 1,
      limit = 9,
      status = "all",
      search = "",
      sort = "recent"
    } = req.query;

    page = Number(page);
    limit = Number(limit);

    // Get student enrollments
    let enrollments = await Enrollment.find({
      studentId: req.user.id
    })
      .populate({
        path: "courseId",
        populate: {
          path: "instructorId",
          select: "fullName profilePhoto"
        }
      });

    // remove deleted courses
    enrollments = enrollments.filter(item => item.courseId);

    // search
    if (search) {
      enrollments = enrollments.filter(item =>
        item.courseId.title
          .toLowerCase()
          .includes(search.toLowerCase())
      );
    }

    // filter
    if (status === "completed") {
      enrollments = enrollments.filter(
        item => item.progressPercentage >= 100
      );
    }

    if (status === "in-progress") {
      enrollments = enrollments.filter(
        item => item.progressPercentage < 100
      );
    }

    // sorting
    if (sort === "oldest") {
      enrollments.sort(
        (a, b) => a.createdAt - b.createdAt
      );
    }

    if (sort === "recent") {
      enrollments.sort(
        (a, b) => b.createdAt - a.createdAt
      );
    }

    if (sort === "progress") {
      enrollments.sort(
        (a, b) =>
          b.progressPercentage -
          a.progressPercentage
      );
    }

    const total = enrollments.length;

    const start = (page - 1) * limit;

    const end = start + limit;

    const data = enrollments
      .slice(start, end)
      .map(item => {

        const course = item.courseId;

        let lastLesson = "";

        if (
          course.modules &&
          course.modules.length >
            item.currentModule
        ) {
          const module =
            course.modules[item.currentModule];

          if (
            module.lessons &&
            module.lessons.length >
              item.currentLesson
          ) {
            lastLesson =
              module.lessons[
                item.currentLesson
              ].title;
          }
        }

        return {

          enrollmentId: item._id,

          courseId: course._id,

          title: course.title,

          thumbnail:
            course.thumbnail ||
            course.image,

          category: course.category,

          instructor:
            course.instructorId
              ? {
                  _id:
                    course.instructorId._id,
                  fullName:
                    course.instructorId
                      .fullName,
                  profilePhoto:
                    course.instructorId
                      .profilePhoto
                }
              : null,

          progress:
            item.progressPercentage,

          status:
            item.progressPercentage >= 100
              ? "completed"
              : "in-progress",

          completed:
            item.progressPercentage >= 100,

          lastLesson,

          totalModules:
            course.modules.length,

          totalLessons:
            course.modules.reduce(
              (sum, module) =>
                sum +
                module.lessons.length,
              0
            ),

          certificate:
            course.certificate,

          createdAt:
            item.createdAt
        };
      });

    res.status(200).json({
      success: true,
      page,
      limit,
      total,
      totalPages: Math.ceil(
        total / limit
      ),
      courses: data
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

exports.reviewCourse = async (req, res) => {
  try {

    const { courseId } = req.params;

    const { rating, review } = req.body;

    if (!rating) {
      return res.status(400).json({
        success: false,
        message: "Rating is required"
      });
    }

    // Course exists?
    const course = await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    // Student enrolled?
    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId
    });

    if (!enrollment) {
      return res.status(400).json({
        success: false,
        message: "You are not enrolled in this course"
      });
    }

    // Already reviewed?
    const alreadyReviewed = await Review.findOne({
      studentId: req.user.id,
      courseId
    });

    if (alreadyReviewed) {
      return res.status(400).json({
        success: false,
        message: "You have already reviewed this course"
      });
    }

    // Create Review
    const newReview = await Review.create({
      studentId: req.user.id,
      courseId,
      rating,
      review
    });

    // Update Course Rating
    const reviews = await Review.find({ courseId });

    const totalRating = reviews.reduce(
      (sum, item) => sum + item.rating,
      0
    );

    const averageRating =
      totalRating / reviews.length;

    course.rating = averageRating.toFixed(1);

    course.totalReviews = reviews.length;

    await course.save();

    res.status(201).json({
      success: true,
      message: "Review submitted successfully",
      data: newReview
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

// ================= COURSE PLAYER =================
exports.getCoursePlayer = async (req, res) => {

  try {

    const { courseId } = req.params;

    const course =
      await Course.findOne({

        _id: courseId,

        status: "published",

        visibility: "public"

      })

      .populate(
        "instructorId",
        "fullName profilePhoto headline bio"
      );

    if (!course) {

      return res.status(404).json({

        success: false,

        message: "Course not found"

      });

    }

    // The course player must return the student's enrollment explicitly.
    // The web client uses this value to guard paid lesson access.
    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId: course._id
    });

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "Enroll in this course before accessing its lessons"
      });
    }

    const completedLessonIds = new Set(
      (enrollment.completedLessons || []).map((item) => String(item.lessonId))
    );
    const unlockedModuleIds = new Set(
      (enrollment.unlockedModules || []).map((moduleId) => String(moduleId))
    );
    const standaloneQuizzes = await Quiz.find({ courseId: course._id })
      .select("_id lessonId")
      .lean();
    const quizByLessonId = new Map(
      standaloneQuizzes.map((quiz) => [String(quiz.lessonId), String(quiz._id)])
    );

    // ============================
    // TOTALS
    // ============================

    let totalLessons = 0;

    let completedLessons = 0;

    let totalDuration = 0;

    course.modules.forEach(module => {

      totalLessons += module.lessons.length;

      module.lessons.forEach(lesson => {

        totalDuration += Number(
          lesson.duration || 0
        );

      });

    });

    // ============================
    // FIRST MODULE
    // ============================

    const firstModule =
      course.modules.length
        ? course.modules[0]
        : null;

    const firstLesson =
      firstModule &&
      firstModule.lessons.length
        ? firstModule.lessons[0]
        : null;

    // ============================
    // SIDEBAR MODULES
    // ============================

    const modules =
      course.modules.map(module => {

        return {

          _id:
            module._id,

          title:
            module.title,

          order:
            module.order,

          completed: (module.lessons || []).every((lesson) => completedLessonIds.has(String(lesson._id))),

          locked: unlockedModuleIds.size > 0 && !unlockedModuleIds.has(String(module._id)),

          totalLessons:
            module.lessons.length,

          duration:
            module.lessons.reduce(

              (sum, lesson) =>

                sum +

                Number(
                  lesson.duration || 0
                ),

              0

            ),

          lessons:

            module.lessons.map(

              lesson => ({

                _id:
                  lesson._id,

                title:
                  lesson.title,

                description:
                  lesson.description,

                duration:
                  lesson.duration,

                type:
                  lesson.type,

                videoUrl:
                  lesson.videoUrl || "",

                pdfUrl:
                  lesson.pdfUrl || "",

                ...getStudentLessonQuizMetadata(
                  lesson,
                  quizByLessonId.get(String(lesson._id)) || null
                ),

                preview:
                  lesson.isPreview,

                completed: completedLessonIds.has(String(lesson._id)),

                current:
                  firstLesson &&
                  lesson._id.toString() ===
                  firstLesson._id.toString(),

                locked: unlockedModuleIds.size > 0 && !unlockedModuleIds.has(String(module._id))

              })

            )

        };

      });

    // ============================
    // RESOURCES
    // ============================

    let resources = [];

    if (firstLesson) {

      resources =
        firstLesson.resources || [];

    }

    // ============================
    // NAVIGATION
    // ============================

    let nextLesson = null;

    if (

      firstModule &&

      firstModule.lessons.length > 1

    ) {

      nextLesson = {

        _id:
          firstModule.lessons[1]._id,

        title:
          firstModule.lessons[1].title

      };

    }

    // ============================
    // RESPONSE
    // ============================

    return res.status(200).json({

      success:true,

      data:{

        enrollment: {
          isEnrolled: true,
          enrollmentId: enrollment._id,
          status: enrollment.status,
          progressPercentage: enrollment.progressPercentage,
          currentModuleId: enrollment.currentModuleId,
          currentLessonId: enrollment.currentLessonId,
          unlockedModules: enrollment.unlockedModules || [],
          completedLessons: enrollment.completedLessons || [],
          lastAccessedAt: enrollment.lastAccessedAt
        },

        course:{

          _id:
            course._id,

          title:
            course.title,

          subtitle:
            course.subtitle,

          thumbnail:
            course.thumbnail ||

            course.image ||

            "",

          description:
            course.description,

          category:
            course.category,

          level:
            course.level,

          language:
            course.language,

          certificate:
            course.certificate

        },

        instructor:{

          _id:
            course.instructorId?._id,

          fullName:
            course.instructorId?.fullName ||

            "",

          profilePhoto:
            course.instructorId?.profilePhoto ||

            "",

          headline:
            course.instructorId?.headline ||

            "",

          bio:
            course.instructorId?.bio ||

            ""

        },

        progress:{

          completedLessons,

          totalLessons,

          percentage: enrollment.progressPercentage

        },

        stats:{

          totalModules:
            course.modules.length,

          totalLessons,

          totalDuration

        },

        currentModule:{

          _id:
            firstModule?._id ||

            null,

          title:
            firstModule?.title ||

            ""

        },

        currentLesson:

          firstLesson ?

          {

            _id:
              firstLesson._id,

            title:
              firstLesson.title,

            description:
              firstLesson.description,

            duration:
              firstLesson.duration,

            type:
              firstLesson.type,

            videoUrl:
              firstLesson.videoUrl ||

              "",

            pdfUrl:
              firstLesson.pdfUrl ||

              "",

            overview:
              firstLesson.description ||

              "",

            notes:[],

            discussion:[],

            resources

          }

          :

          null,

        modules,

        navigation:{

          previousLesson:null,

          nextLesson

        }

      }

    });

  }

  catch(error){

    console.log(error);

    return res.status(500).json({

      success:false,

      message: "Server error"

    });

  }

};

exports.completeLesson = async (req, res) => {

  try {

    const { courseId, lessonId } = req.params;

    const enrollment =
      await Enrollment.findOne({
        studentId: req.user.id,
        courseId
      });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Enrollment not found"
      });
    }

    const course =
      await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    let foundModule = null;
    let foundLesson = null;

    let moduleIndex = -1;
    let lessonIndex = -1;

    // ================= FIND LESSON =================

    for (let i = 0; i < course.modules.length; i++) {

      const module = course.modules[i];

      const index =
        module.lessons.findIndex(
          lesson =>
            lesson._id.toString() ===
            lessonId
        );

      if (index !== -1) {

        foundModule = module;
        foundLesson = module.lessons[index];

        moduleIndex = i;
        lessonIndex = index;

        break;
      }
    }

    if (!foundLesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found"
      });
    }

    const lessonRequiresQuiz = Boolean(
      foundLesson.quiz?.questions?.length ||
      foundLesson.mcqData?.questions?.length ||
      foundLesson.type === "quiz" ||
      foundLesson.type === "mcq"
    );
    const lessonQuiz = await Quiz.findOne({ lessonId: foundLesson._id }).select("_id").lean();
    if (lessonRequiresQuiz || lessonQuiz) {
      const passedQuiz = lessonQuiz
        ? await QuizResult.exists({
            studentId: req.user.id,
            quizId: lessonQuiz._id,
            passed: true
          })
        : null;
      if (!passedQuiz) {
        return res.status(400).json({
          success: false,
          message: "Pass this lesson's quiz before marking it complete"
        });
      }
    }

    // ================= ALREADY COMPLETED =================

    const alreadyCompleted =
      enrollment.completedLessons.some(
        item =>
          item.lessonId.toString() ===
          lessonId
      );

    if (!alreadyCompleted) {

      enrollment.completedLessons.push({

        moduleId: foundModule._id,

        lessonId: foundLesson._id,

        completedAt: new Date()

      });

    }

    // ================= NEXT LESSON =================

    let nextLesson = null;
    let nextModule = null;

    // Same Module

    if (
      lessonIndex + 1 <
      foundModule.lessons.length
    ) {

      nextLesson =
        foundModule.lessons[
          lessonIndex + 1
        ];

      nextModule =
        foundModule;

    }

    // Next Module

    else if (
      moduleIndex + 1 <
      course.modules.length
    ) {

      nextModule =
        course.modules[
          moduleIndex + 1
        ];

      nextLesson =
        nextModule.lessons[0];

      // unlock next module

      const unlocked =
        enrollment.unlockedModules.some(
          item =>
            item.toString() ===
            nextModule._id.toString()
        );

      if (!unlocked) {

        enrollment.unlockedModules.push(
          nextModule._id
        );

      }

    }

    // ================= UPDATE POINTER =================

    if (nextLesson) {

      enrollment.currentModuleId =
        nextModule._id;

      enrollment.currentLessonId =
        nextLesson._id;

    }

    enrollment.lastAccessedAt =
      new Date();

    const certificate = await syncCourseProgress({
      enrollment,
      course,
      studentId: req.user.id
    });

    await enrollment.save();

    return res.status(200).json({

      success: true,

      message:
        "Lesson completed successfully",

      data: {

        progress:
          enrollment.progressPercentage,

        completedLessons:
          enrollment.completedLessons.length,

        currentModuleId:
          enrollment.currentModuleId,

        currentLessonId:
          enrollment.currentLessonId,

        nextLesson:

          nextLesson ?

          {

            _id:
              nextLesson._id,

            title:
              nextLesson.title,

            type:
              nextLesson.type

          }

          :

          null,

        completed:
          enrollment.status ===
          "completed",

        certificate:
          certificate
            ? {
                _id: certificate._id,
                title: certificate.title,
                issuedAt: certificate.issuedAt
              }
            : null

      }

    });

  }

  catch (error) {

    

    console.error("Error in Student/courseController.js:", error);
return res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};

exports.changeLesson = async (req, res) => {

  try {

    const { courseId, lessonId } = req.params;

    const enrollment =
      await Enrollment.findOne({
        studentId: req.user.id,
        courseId
      });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: "Enrollment not found"
      });
    }

    const course =
      await Course.findById(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found"
      });
    }

    let currentModule = null;
    let currentLesson = null;

    let moduleIndex = -1;
    let lessonIndex = -1;

    // ================= FIND LESSON =================

    for (let i = 0; i < course.modules.length; i++) {

      const module = course.modules[i];

      const index =
        module.lessons.findIndex(
          lesson =>
            lesson._id.toString() ===
            lessonId
        );

      if (index !== -1) {

        currentModule = module;
        currentLesson = module.lessons[index];

        moduleIndex = i;
        lessonIndex = index;

        break;
      }
    }

    if (!currentLesson) {

      return res.status(404).json({

        success: false,

        message: "Lesson not found"

      });

    }

    // ================= SAVE CURRENT POSITION =================

    enrollment.currentModuleId =
      currentModule._id;

    enrollment.currentLessonId =
      currentLesson._id;

    enrollment.lastAccessedAt =
      new Date();

    await enrollment.save();

    // ================= PREVIOUS LESSON =================

    let previousLesson = null;

    if (lessonIndex > 0) {

      previousLesson =
        currentModule.lessons[
          lessonIndex - 1
        ];

    } else if (moduleIndex > 0) {

      const previousModule =
        course.modules[moduleIndex - 1];

      previousLesson =
        previousModule.lessons[
          previousModule.lessons.length - 1
        ];

    }

    // ================= NEXT LESSON =================

    let nextLesson = null;

    if (
      lessonIndex <
      currentModule.lessons.length - 1
    ) {

      nextLesson =
        currentModule.lessons[
          lessonIndex + 1
        ];

    } else if (
      moduleIndex <
      course.modules.length - 1
    ) {

      const nextModule =
        course.modules[moduleIndex + 1];

      nextLesson =
        nextModule.lessons[0];

    }

    // ================= RESOURCES =================

    const resources =
      currentLesson.resources || [];
    const standaloneQuiz = await Quiz.findOne({ lessonId: currentLesson._id })
      .select("_id")
      .lean();
    const quizMetadata = getStudentLessonQuizMetadata(
      currentLesson,
      standaloneQuiz?._id || null
    );

    // ================= RESPONSE =================

    return res.status(200).json({

      success: true,

      data: {

        module: {

          _id:
            currentModule._id,

          title:
            currentModule.title

        },

        lesson: {

          _id:
            currentLesson._id,

          title:
            currentLesson.title,

          description:
            currentLesson.description,

          type:
            currentLesson.type,

          duration:
            currentLesson.duration,

          videoUrl:
            currentLesson.videoUrl ||

            "",

          pdfUrl:
            currentLesson.pdfUrl ||

            "",

          ...quizMetadata,

          resources

        },

        previousLesson:

          previousLesson ?

          {

            _id:
              previousLesson._id,

            title:
              previousLesson.title

          }

          :

          null,

        nextLesson:

          nextLesson ?

          {

            _id:
              nextLesson._id,

            title:
              nextLesson.title

          }

          :

          null,

        progress:
          enrollment.progressPercentage

      }

    });

  }

  catch (error) {

    

    console.error("Error in Student/courseController.js:", error);
return res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};

exports.getLessonResources = async (req, res) => {

  try {

    const { courseId, lessonId } = req.params;

    const enrollment =
      await Enrollment.findOne({
        studentId: req.user.id,
        courseId
      });

    if (!enrollment) {

      return res.status(404).json({

        success: false,

        message: "Enrollment not found"

      });

    }

    const course =
      await Course.findById(courseId);

    if (!course) {

      return res.status(404).json({

        success: false,

        message: "Course not found"

      });

    }

    let lesson = null;

    for (const module of course.modules) {

      const found =
        module.lessons.find(
          item =>
            item._id.toString() ===
            lessonId
        );

      if (found) {

        lesson = found;

        break;

      }

    }

    if (!lesson) {

      return res.status(404).json({

        success: false,

        message: "Lesson not found"

      });

    }

    const resources =
      lesson.resources.map(file => ({

        _id:
          file._id,

        name:
          file.name,

        fileName:
          file.fileName,

        fileUrl:
          file.fileUrl,

        fileType:
          file.fileType,

        fileSize:
          file.fileSize,

        uploadedAt:
          file.uploadedAt

      }));

    return res.status(200).json({

      success: true,

      count:
        resources.length,

      data:
        resources

    });

  }

  catch (error) {

    

    console.error("Error in Student/courseController.js:", error);
return res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};


// ===== create quiz =====
exports.createQuiz = async (req, res) => {
  try {

    const {
      courseId,
      moduleId,
      lessonId,
      questions
    } = req.body;

    const course = await Course.findOne({
      _id: courseId,
      instructorId: req.user.id
    });
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found or you do not manage this course"
      });
    }
    const module = course.modules.id(moduleId);
    const lesson = module?.lessons.id(lessonId);
    if (!module || !lesson) {
      return res.status(404).json({
        success: false,
        message: "Course module or lesson not found"
      });
    }
    if (!Array.isArray(questions) || !questions.length) {
      return res.status(400).json({
        success: false,
        message: "At least one quiz question is required"
      });
    }

    const quiz = await Quiz.create({
      ...req.body,
      courseId: course._id,
      moduleId: module._id,
      lessonId: lesson._id,
      totalQuestions: questions.length
    });

    res.status(201).json({
      success: true,
      message: "Quiz created successfully",
      data: quiz
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

// ====== quiz ======
exports.getQuizForStudent = async (req, res) => {
  try {

    let quiz = await Quiz.findOne({
      lessonId: req.params.lessonId
    });

    if (!quiz) {
      const course = await Course.findOne({ "modules.lessons._id": req.params.lessonId });
      if (!course) return res.status(404).json({ success: false, message: "Quiz not found" });

      const enrollment = await Enrollment.findOne({ studentId: req.user.id, courseId: course._id });
      if (!enrollment) {
        return res.status(403).json({ success: false, message: "Enroll in this course before taking its quiz" });
      }

      const module = course.modules.find((item) => item.lessons.some((lesson) => String(lesson._id) === String(req.params.lessonId)));
      const lesson = module?.lessons.find((item) => String(item._id) === String(req.params.lessonId));
      const embeddedQuiz = lesson?.quiz?.questions?.length
        ? lesson.quiz
        : lesson?.mcqData?.questions?.length
          ? lesson.mcqData
          : null;
      const questions = (embeddedQuiz?.questions || [])
        .filter((question) => question?.question && Array.isArray(question.options) && question.options.length >= 2)
        .map((question) => ({
          question: question.question,
          hint: question.hint || "",
          options: question.options.map((option, index) => ({
            text: typeof option === "string" ? option : option?.text || "",
            isCorrect:
              typeof option === "object" && typeof option?.isCorrect === "boolean"
                ? option.isCorrect
                : index === Number(question.correctOption)
          }))
        }));

      if (!questions.length) {
        return res.status(404).json({ success: false, message: "No quiz has been added to this lesson yet" });
      }

      try {
        quiz = await Quiz.create({
          courseId: course._id,
          moduleId: module._id,
          lessonId: lesson._id,
          title: embeddedQuiz?.title || lesson.title || "Lesson quiz",
          description: embeddedQuiz?.description || lesson.description || "",
          passingMarks: Number(embeddedQuiz?.passingMarks ?? embeddedQuiz?.passingScore) || 40,
          totalQuestions: questions.length,
          questions
        });
      } catch (createError) {
        if (createError?.code !== 11000) throw createError;
        quiz = await Quiz.findOne({ lessonId: req.params.lessonId });
      }
    } else {
      const enrollment = await Enrollment.findOne({ studentId: req.user.id, courseId: quiz.courseId });
      if (!enrollment) {
        return res.status(403).json({ success: false, message: "Enroll in this course before taking its quiz" });
      }
    }

    const quizPayload = quiz.toObject ? quiz.toObject() : quiz;
    const studentQuiz = {
      ...quizPayload,
      questions: (quizPayload.questions || []).map((question) => ({
        _id: question._id,
        question: question.question,
        hint: question.hint || "",
        options: (question.options || []).map((option) => ({
          _id: option._id,
          text: option.text
        }))
      }))
    };

    res.status(200).json({
      success: true,
      data: studentQuiz
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};


exports.submitQuiz = async (req, res) => {
  try {

    const studentId = req.user.id;
    const answers = Array.isArray(req.body.answers) ? req.body.answers : [];

    const quiz =
      await Quiz.findById(
        req.params.quizId
      );

    if (!quiz) {
      return res.status(404).json({
        success: false,
        message: "Quiz not found"
      });
    }

    const enrollment = await Enrollment.findOne({
      studentId,
      courseId: quiz.courseId
    });

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: "Enroll in this course before submitting its quiz"
      });
    }

    const existingResult =
      await QuizResult.findOne({
        studentId,
        quizId: quiz._id
      });

    const alreadyPassed = existingResult?.passed === true;
    let score = alreadyPassed ? existingResult.score : 0;
    let evaluatedAnswers = alreadyPassed ? existingResult.answers : [];

    if (!alreadyPassed) {
      evaluatedAnswers = [];
      quiz.questions.forEach(
        (question) => {

        const submittedAnswer =
          answers.find(
            (answer) =>
              String(
                answer.questionId
              ) ===
              String(
                question._id
              )
          );

        if (!submittedAnswer)
          return;

        const correctOption =
          question.options.find(
            (option) =>
              option.isCorrect
          );

        const isCorrect = Boolean(correctOption) &&
          String(
            correctOption._id
          ) ===
          String(
            submittedAnswer.selectedOptionId
          );

        if (isCorrect) {
          score++;
        }

        evaluatedAnswers.push({
          questionId:
            question._id,

          selectedOptionId:
            submittedAnswer.selectedOptionId,

          isCorrect
        });
        }
      );
    }

    const totalMarks =
      quiz.questions.length;

    const percentage = alreadyPassed
      ? existingResult.percentage
      : (score / totalMarks) * 100;

    const passed = alreadyPassed || percentage >= quiz.passingMarks;

    const result = existingResult || new QuizResult({
        quizId: quiz._id,
        studentId
      });
    if (!alreadyPassed) {
      result.answers = evaluatedAnswers;
      result.score = score;
      result.totalMarks = totalMarks;
      result.percentage = percentage;
      result.passed = passed;
      await result.save();
    }

    let certificate = null;
    if (passed) {
      const course = await Course.findById(quiz.courseId);
      const module = course?.modules?.find((item) => String(item._id) === String(quiz.moduleId));
      const lesson = module?.lessons?.find((item) => String(item._id) === String(quiz.lessonId));
      const alreadyCompleted = enrollment.completedLessons.some(
        (item) => String(item.lessonId) === String(quiz.lessonId)
      );

      if (course && lesson && !alreadyCompleted) {
        enrollment.completedLessons.push({
          moduleId: module._id,
          lessonId: lesson._id,
          completedAt: new Date()
        });
      }

      if (course && lesson) {
        enrollment.currentModuleId = module._id;
        enrollment.currentLessonId = lesson._id;
        enrollment.lastAccessedAt = new Date();
        certificate = await syncCourseProgress({ enrollment, course, studentId });
        await enrollment.save();
      }
    }

    res.status(200).json({
      success: true,
      message:
        "Quiz submitted successfully",
      data: {
        ...result.toObject(),
        courseCompleted: enrollment.status === "completed",
        certificate: certificate
          ? {
              _id: certificate._id,
              title: certificate.title,
              issuedAt: certificate.issuedAt
            }
          : null
      }
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

exports.getQuizResult = async ( req, res) => {
  try {

    const studentId = req.user.id;
    const { quizId } = req.params;

    const result =
      await QuizResult.findOne({
        studentId,
        quizId
      }).populate(
        "studentId",
        "fullName email"
      );

    if (!result) {
      return res.status(404).json({
        success: false,
        message:
          "Result not found"
      });
    }

    res.status(200).json({
      success: true,
      data: result
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

// ==== create progress =====


exports.createProgress = async (req, res) => {
  try {
    const courseId = req.body?.courseId;
    if (!courseId) {
      return res.status(400).json({ success: false, message: "Course ID is required" });
    }

    const enrollment = await Enrollment.findOne({
      studentId: req.user.id,
      courseId,
    });
    if (!enrollment) {
      return res.status(404).json({ success: false, message: "Course enrollment not found" });
    }

    const progress = await Progress.findOneAndUpdate(
      { studentId: req.user.id, courseId },
      {
        $setOnInsert: {
          studentId: req.user.id,
          courseId,
          progressPercentage: enrollment.progressPercentage,
          completed: enrollment.status === "completed",
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );

    return res.status(200).json({
      success: true,
      message: "Progress created successfully",
      data: progress
    });

  } catch (error) {

    

    console.error("Error in Student/courseController.js:", error);
return res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};


// ==== progress & certificates =====

exports.getProgress = async (req, res) => {
  try {
    if (
      req.params.studentId &&
      String(req.params.studentId) !== String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only view your own progress"
      });
    }

    const [progressEntries, enrollments] = await Promise.all([
      Progress.find({ studentId: req.user.id })
        .populate("courseId", "title thumbnail image stats certificate"),
      Enrollment.find({ studentId: req.user.id })
        .populate("courseId", "title thumbnail image stats certificate")
    ]);
    const completedEnrollments = enrollments.filter(
      (item) => item.status === "completed" || Number(item.progressPercentage) >= 100
    );

    for (const enrollment of completedEnrollments) {
      const course = enrollment.courseId;
      if (!course?._id || course.certificate === false) continue;

      let courseProgress = progressEntries.find(
        (entry) => String(entry.courseId?._id || entry.courseId) === String(course._id)
      );
      if (!courseProgress) {
        courseProgress = new Progress({
          studentId: req.user.id,
          courseId: course._id,
          completed: true,
          progressPercentage: 100
        });
        progressEntries.push(courseProgress);
      }

      const title = `${course.title} - Completion Certificate`;
      const legacyTitle = `${course.title} — Completion Certificate`;
      const hasCertificate = courseProgress.certificates.some(
        (item) => item.title === title || item.title === legacyTitle
      );
      if (!hasCertificate) {
        courseProgress.certificates.push({ title, issuedAt: enrollment.completedAt || new Date() });
        await courseProgress.save();
      }
    }

    const certificates = progressEntries.flatMap((entry) =>
      (entry.certificates || []).map((certificate) => ({
        ...(certificate.toObject ? certificate.toObject() : certificate),
        courseId: entry.courseId?._id || entry.courseId,
        courseTitle: entry.courseId?.title || "Course"
      }))
    );
    const overallProgress = enrollments.length
      ? Math.round(
          enrollments.reduce((sum, item) => sum + Number(item.progressPercentage || 0), 0) /
            enrollments.length
        )
      : 0;
    const totalMinutes = enrollments.reduce(
      (sum, item) => sum + Number(item.courseId?.stats?.totalDuration || 0),
      0
    );
    const progress = {
      statistics: {
        coursesCompleted: completedEnrollments.length,
        coursesInProgress: enrollments.length - completedEnrollments.length,
        overallProgress,
        totalLearningHours: Math.round((totalMinutes / 60) * 10) / 10
      },
      recentlyCompleted: completedEnrollments.map((item) => ({
        courseId: item.courseId?._id || item.courseId,
        title: item.courseId?.title || "Course",
        thumbnail: item.courseId?.thumbnail || item.courseId?.image || "",
        completedAt: item.completedAt
      })),
      certificates
    };

    res.status(200).json({
      success: true,
      data: progress
    });
 
  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);

 
    res.status(500).json({
      success: false,
      message: "Server error"
    });
 
  }
};
 

exports.downloadCertificate = async ( req, res) => {
  try {

    if (
      req.params.studentId &&
      String(req.params.studentId) !== String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You can only download your own certificates"
      });
    }

    const progress = await Progress.findOne({
      studentId: req.user.id,
      "certificates._id": req.params.certificateId
    }).populate("courseId", "title");

    if (!progress) {
      return res.status(404).json({
        success: false,
        message: "Progress not found"
      });
    }

    const certificate =
      progress.certificates.id(
        req.params.certificateId
      );

    if (!certificate) {
      return res.status(404).json({
        success: false,
        message: "Certificate not found"
      });
    }

    const student = await Student.findById(req.user.id).select("fullName").lean();
    const pdf = buildCertificatePdf({
      studentName: student?.fullName || "Bandhan Student",
      courseTitle: progress.courseId?.title || certificate.title.replace(/ - Completion Certificate$/, ""),
      issuedAt: certificate.issuedAt,
      certificateId: certificate._id
    });

    const fileName = `${String(progress.courseId?.title || "course-certificate")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "") || "course-certificate"}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Content-Length", pdf.length);
    return res.status(200).send(pdf);

  } catch (error) {

    

    console.error("Error in Student/courseController.js:", error);
return res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};


// ===== profile ====== 

exports.createProfile = async (req, res) => {
  try {

    const existingProfile = await Profile.findOne({
      userId: req.user.id
    });

    // ===== PROFILE EXISTS =====
    if (existingProfile) {

      return res.status(400).json({
        success: false,
        message: "Profile already created"
      });
    }

    // ===== CREATE =====
    const profile = await Profile.create({

      userId: req.user.id,

      ...req.body
    });

    res.json({
      success: true,

      message: "Profile created successfully",

      profile: {

        profileId: profile._id,

        userId: profile.userId,

        profilePhoto: profile.profilePhoto,

        coverPhoto: profile.coverPhoto,

        fullName: profile.fullName,

        username: profile.username,

        bio: profile.bio,

        email: profile.email,

        contactNumber: profile.contactNumber,

        city: profile.city,

        state: profile.state,

        country: profile.country,

        profileCompleted: profile.profileCompleted,

        createdAt: profile.createdAt
      }
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};



// ===== GET PROFILE =====
exports.getProfile = async (req, res) => {
  try {

    const profile = await Profile.findOne({
      userId: req.user.id
    });

    if (!profile) {

      return res.status(404).json({
        success: false,
        message: "Profile not found"
      });
    }

    res.json({
      success: true,
      profile
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};



// ===== UPDATE PROFILE =====
exports.updateProfile = async (req, res) => {
  try {

    const profile = await Profile.findOneAndUpdate(

      {
        userId: req.user.id
      },

      {
        $set: req.body
      },

      {
        new: true
      }
    );

    if (!profile) {

      return res.status(404).json({
        success: false,
        message: "Profile not found"
      });
    }

    res.json({
      success: true,
      message: "Profile updated successfully",
      profile
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};



// ===== DELETE PROFILE =====
exports.deleteProfile = async (req, res) => {
  try {

    const profile = await Profile.findOneAndDelete({
      userId: req.user.id
    });

    if (!profile) {

      return res.status(404).json({
        success: false,
        message: "Profile not found"
      });
    }

    res.json({
      success: true,
      message: "Profile deleted successfully"
    });

  } catch (error) {
    // console.error("Error in controllers/Student/courseController.js:", error);


    res.status(500).json({
      success: false,
      message: "Server error"
    });

  }
};

// ========= notifications =========
exports.createNotification = async (req, res) => {

  try {

    const {

      title,

      message,

      type

    } = req.body;

    if (!title || !message) {

      return res.status(400).json({

        success: false,

        message:
          "Title and message are required"

      });

    }

    const notification =
      await Notification.create({

        userId:
          req.user.id,

        userModel: "Student",

        title,

        message,

        type:
          type || "system"

      });

    res.status(201).json({

      success: true,

      message:
        "Notification created successfully",

      data: {

        notificationId:
          notification._id,

        userId:
          notification.userId,

        title:
          notification.title,

        message:
          notification.message,

        type:
          notification.type,

        isRead:
          notification.isRead,

        createdAt:
          notification.createdAt

      }

    });

  }

  catch (error) {

    console.log(error);

    res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};


exports.getNotifications = async (req, res) => {
  try {

    const { type = "all" } = req.query;

    // ================= FILTER =================

    const query = {
      userId: req.user.id
    };

    if (type !== "all") {
      query.type = type;
    }

    // ================= NOTIFICATIONS =================

    const notifications = await Notification.find(query)
      .sort({ createdAt: -1 });

    // ================= COUNTS =================

    const totalNotifications = await Notification.countDocuments({
      userId: req.user.id
    });

    const unreadCount = await Notification.countDocuments({
      userId: req.user.id,
      isRead: false
    });

    // ================= LEARNING PROGRESS =================

    const enrollments = await Enrollment.find({
      studentId: req.user.id
    }).populate("courseId", "title thumbnail");

    const learningProgress = enrollments.map(item => ({

      courseId:
        item.courseId?._id,

      courseName:
        item.courseId?.title || "",

      thumbnail:
        item.courseId?.thumbnail || "",

      progress:
        item.progressPercentage || 0

    }));

    // ================= FORMAT =================

    const formattedNotifications =
      notifications.map(item => ({

        notificationId:
          item._id,

        title:
          item.title,

        message:
          item.message,

        type:
          item.type,

        isRead:
          item.isRead,

        courseId:
          item.courseId || null,

        redirectUrl:
          item.redirectUrl || "",

        icon:
          item.icon || "",

        createdAt:
          item.createdAt

      }));

    // ================= RESPONSE =================

    res.status(200).json({

      success: true,

      data: {

        totalNotifications,

        unreadCount,

        learningProgress,

        notifications:
          formattedNotifications

      }

    });

  }

  catch (error) {

    console.log(error);

    res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};


// ===== MARK AS READ =====
exports.markAsRead = async (req, res) => {
  try {

    const notification =
      await Notification.findOne({

        _id: req.params.id,

        userId: req.user.id

      });

    if (!notification) {

      return res.status(404).json({

        success: false,

        message: "Notification not found"

      });

    }

    if (notification.isRead) {

      return res.status(200).json({

        success: true,

        message: "Notification already marked as read",

        data: {

          notificationId:
            notification._id,

          isRead:
            notification.isRead

        }

      });

    }

    notification.isRead = true;

    await notification.save();

    res.status(200).json({

      success: true,

      message: "Notification marked as read",

      data: {

        notificationId:
          notification._id,

        isRead:
          notification.isRead

      }

    });

  }

  catch (error) {

    console.log(error);

    res.status(500).json({

      success: false,

      message: "Server error"

    });

  }

};

// ================= MARK ALL NOTIFICATIONS AS READ =================

exports.markAllAsRead = async (req, res) => {

  try {

    const result =
      await Notification.updateMany(

        {

          userId: req.user.id,

          isRead: false

        },

        {

          $set: {

            isRead: true

          }

        }

      );

    res.status(200).json({

      success: true,

      message: "All notifications marked as read",

      data: {

        modifiedCount:
          result.modifiedCount

      }

    });

  }

  catch (error) {

    console.log(error);

    res.status(500).json({

      success: false,

      message: "Server error"

    });

  }

};


// ===== DELETE NOTIFICATION =====
exports.deleteNotification = async (req, res) => {

  try {

    const notification =
      await Notification.findOne({

        _id: req.params.id,

        userId: req.user.id

      });

    if (!notification) {

      return res.status(404).json({

        success: false,

        message: "Notification not found"

      });

    }

    await Notification.findByIdAndDelete(
      notification._id
    );

    res.status(200).json({

      success: true,

      message:
        "Notification deleted successfully",

      data: {

        notificationId:
          notification._id

      }

    });

  }

  catch (error) {

    console.log(error);

    res.status(500).json({

      success: false,

      message:
        "Server error"

    });

  }

};
