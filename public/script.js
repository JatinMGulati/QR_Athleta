document.addEventListener('DOMContentLoaded', () => {
    const resultIcon = document.getElementById('result-icon');

    if (resultIcon) {
        // This is a placeholder for a more advanced holographic effect.
        // For a true holographic effect, you would need WebGL or a canvas library
        // to render dynamic, light-reactive 3D elements.
        // For now, we'll simulate a subtle effect with CSS transforms and shadows.

        resultIcon.style.transition = 'transform 0.5s ease-out, box-shadow 0.5s ease-out';

        resultIcon.addEventListener('mousemove', (e) => {
            const { clientX, clientY } = e;
            const { left, top, width, height } = resultIcon.getBoundingClientRect();

            const centerX = left + width / 2;
            const centerY = top + height / 2;

            const moveX = (clientX - centerX) / (width / 2) * 10; // -10 to 10
            const moveY = (clientY - centerY) / (height / 2) * 10; // -10 to 10

            resultIcon.style.transform = `perspective(1000px) rotateY(${moveX}deg) rotateX(${-moveY}deg)`;
            resultIcon.style.boxShadow = `${-moveX}px ${-moveY}px 15px rgba(0, 255, 255, 0.4), ${moveX}px ${moveY}px 15px rgba(255, 0, 255, 0.4)`;
        });

        resultIcon.addEventListener('mouseleave', () => {
            resultIcon.style.transform = 'perspective(1000px) rotateY(0deg) rotateX(0deg)';
            resultIcon.style.boxShadow = 'none';
        });
    }
});
