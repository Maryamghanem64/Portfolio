// Ensure this code is in your java.js file

// Initialize ScrollReveal and add animation to elements with class 'animate'
ScrollReveal().reveal('.animate', {
    duration: 1000,
    distance: '50px',
    easing: 'ease-in-out',
    interval: 200 // Adjust interval for staggered animation
});

// Typing effect
const text = "Web Developper, Back-end Developper, Front-end Developper, Machine Learning,Computer Networks And Communication Engineer,Python Developper"; // النص المراد عرضه حرفا بحرف
let index = 0;

function type() {
    const element = document.getElementById("typing-effect");
    element.innerHTML = text.slice(0, index); // عرض النص حتى الحرف الحالي
    index++;

    if (index <= text.length) {
        setTimeout(type, 100); // سرعة الكتابة (100 ميلي ثانية)
    } else {
        setTimeout(() => {
            index = 0; // إعادة التعيين
            type(); // إعادة تشغيل التأثير
        }, 1500); // مهلة قبل إعادة الكتابة (1.5 ثانية)
    }
}

window.onload = type; // بدء التأثير عند تحميل الصفحة
// Show all items initially
document.addEventListener("DOMContentLoaded", function() {
    filterItems("all");
});

function filterItems(category) {
    let items = document.querySelectorAll(".portfolio-item");
    
    items.forEach(item => {
        if (category === "all" || item.classList.contains(category)) {
            item.classList.add("show");
        } else {
            item.classList.remove("show");
        }
    });
}

// Add event listeners to filter buttons
let filterButtons = document.querySelectorAll("#portfolio-filters .btn");
filterButtons.forEach(button => {
    button.addEventListener("click", function() {
        // Remove 'active' class from all buttons and add to the clicked button
        filterButtons.forEach(btn => btn.classList.remove("active"));
        this.classList.add("active");

        // Filter items based on the data-filter attribute
        let category = this.getAttribute("data-filter");
        filterItems(category);
    });
});
flipY = new TimelineMax();
flipY.set(".flipY", {transformPerspective:600});
flipX
  .to(".flipY", 0.3, {rotationY:-180, ease: Power1.easeOut})
  .to(".flipY", 0.8, {rotationY:-360, ease: Power2.easeOut});
  