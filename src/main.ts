import '@playcanvas/web-components';

import { exam } from './game/exam';
import { registerScripts } from './register-scripts';
import './starter.css';

// Every file in src/scripts/ becomes available by name in index.html
await registerScripts();

// The help panel hides itself after a while; the i button (or the I key) brings it back
const help = document.getElementById('help');
const info = document.getElementById('info');
if (help && info) {
    const show = (visible: boolean) => {
        help.classList.toggle('hidden', !visible);
        info.setAttribute('aria-expanded', String(visible));
    };
    const timer = setTimeout(() => show(false), 10000);
    const toggle = () => {
        clearTimeout(timer);
        show(help.classList.contains('hidden'));
    };
    info.addEventListener('click', () => {
        toggle();
        info.blur();
    });
    window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyI' && !exam.enabled) toggle();
    });
}

// Exam mode (F2 or the button) and the German line (T or the button)
const examButton = document.getElementById('exam');
const deButton = document.getElementById('toggle-de');
examButton?.addEventListener('click', () => {
    exam.toggle();
    examButton.blur();
});
exam.onChange(() => {
    if (!examButton) return;
    examButton.setAttribute('aria-pressed', String(exam.enabled));
    const { done, total } = exam.progress();
    examButton.textContent = exam.enabled ? `Examen ${done}/${total}` : 'Examen';
});
deButton?.addEventListener('click', () => {
    document.body.classList.toggle('hide-de');
    deButton.blur();
});

// ?exam in the URL starts with the exam mode on
if (new URLSearchParams(location.search).has('exam')) exam.toggle();
