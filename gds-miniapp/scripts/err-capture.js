(function () {
  var KEY = '__gds_errs';
  function push(msg) {
    try {
      var arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      arr.push(String(msg).slice(0, 300));
      localStorage.setItem(KEY, JSON.stringify(arr.slice(-20)));
    } catch (_) {}
  }
  push('INIT OK @ ' + location.href.slice(0, 60));
  var origErr = console.error.bind(console);
  console.error = function () {
    var args = Array.prototype.slice.call(arguments).map(function (a) {
      return typeof a === 'string' ? a : (a && a.message) || JSON.stringify(a).slice(0, 100);
    });
    push('CE: ' + args.join(' '));
    origErr.apply(null, arguments);
  };
  var origWarn = console.warn.bind(console);
  console.warn = function () {
    push('CW: ' + Array.prototype.slice.call(arguments).join(' '));
    origWarn.apply(null, arguments);
  };
  window.addEventListener('error', function (e) {
    push('ERR: ' + e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno);
  });
  window.addEventListener('unhandledrejection', function (e) {
    push('REJ: ' + (e.reason && e.reason.message ? e.reason.message : e.reason));
  });
})();
