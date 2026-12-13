/* Behaviour of the Temp Notes deadline dialog (runs inside the dialog webview). */
(function () {
	if (window.__tempNotesDialogReady) return;
	window.__tempNotesDialogReady = true;

	function pad(n) { return String(n).padStart(2, '0'); }
	function dateValue(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
	function timeValue(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }

	function presetDate(id) {
		var now = new Date();
		now.setSeconds(0, 0);
		var HOUR = 3600 * 1000;
		if (id === 'h1') return new Date(now.getTime() + HOUR);
		if (id === 'h24') return new Date(now.getTime() + 24 * HOUR);
		if (id === 'd7') return new Date(now.getTime() + 7 * 24 * HOUR);
		if (id === 'eod') return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 0, 0);
		if (id === 'eow') {
			var toSunday = (7 - now.getDay()) % 7;
			return new Date(now.getFullYear(), now.getMonth(), now.getDate() + toSunday, 23, 59, 0, 0);
		}
		return null;
	}

	// Dialogs size to their content, so a width in % or vw would collapse. Use the
	// device screen width to switch to a full-width layout on phones only.
	if (window.screen && window.screen.width <= 600) {
		document.documentElement.classList.add('tn-narrow');
		// Keep the list short enough that the action chips and buttons stay on screen.
		document.documentElement.style.setProperty('--tn-list-max', Math.round((window.screen.height || 640) * 0.3) + 'px');
	}

	// Same sizing as the CSS, set from script too in case the wrapper id changes between Joplin versions.
	function sizeWrapper() {
		var wrap = document.getElementById('joplin-plugin-content');
		if (!wrap) return;
		var narrow = document.documentElement.classList.contains('tn-narrow');
		var wide = !!document.querySelector('.tn-wide');
		var w500 = !!document.querySelector('.tn-w500');
		var w600 = !!document.querySelector('.tn-w600');
		wrap.style.minWidth = (narrow ? 280 : (wide ? 760 : (w600 ? 600 : (w500 ? 500 : 440)))) + 'px';
	}
	sizeWrapper();

	// Lets the native date/time picker icons match a dark or light Joplin theme.
	function applyColorScheme() {
		var root = document.querySelector('.tn-root');
		if (!root) return;
		var m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(getComputedStyle(root).backgroundColor || '');
		if (!m) return;
		var luminance = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
		document.documentElement.style.colorScheme = luminance < 0.5 ? 'dark' : 'light';
	}

	function syncPermanent() {
		var box = document.getElementById('tn-perm-box');
		var value = document.getElementById('tn-perm-value');
		var warn = document.getElementById('tn-perm-warn');
		if (!box || !value || !warn) return;
		value.value = box.checked ? '1' : '0';
		if (box.checked) warn.removeAttribute('hidden'); else warn.setAttribute('hidden', '');
	}

	document.addEventListener('click', function (e) {
		applyColorScheme();
		var target = e.target;
		if (!target || !target.closest) return;
		var btn = target.closest('[data-preset]');
		if (!btn) return;
		var d = presetDate(btn.getAttribute('data-preset'));
		if (!d) return;
		var dateInput = document.querySelector('input[name="date"]');
		var timeInput = document.querySelector('input[name="time"]');
		if (dateInput) dateInput.value = dateValue(d);
		if (timeInput) timeInput.value = timeValue(d);
	});

	document.addEventListener('change', function (e) {
		applyColorScheme();
		if (e.target && e.target.id === 'tn-perm-box') syncPermanent();
	});

	applyColorScheme();
})();
