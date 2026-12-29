/* SHP page: "More contacts" sheet (opened from Who to call). Every Vivint department with only its own buttons:
   Call (call-only numbers), Text (text-only numbers), Email; Save puts one department in iPhone Contacts, Save all puts
   every number and email in one "Vivint Sales Contacts" card. Each card is made here from the team's row (vcOf / allCard). */
(function () {
/* The corporate list is not in this file: every team is a row of the account's corp_contacts table, read after sign-in
   (SHPData.corpContacts) and kept on the device (shpd_cc) so the sheet opens offline. VCF_PHOTO: the picture on every saved card. */
var DEPTS = [], VCF = {};
var VCF_PHOTO = "PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAQDAwMDAgQDAwME\r\n BAQFBgoGBgUFBgwICQcKDgwPDg4MDQ0PERYTDxAVEQ0NExoTFRcYGRkZDxIbHRsYHRYYGRj/2w\r\n BDAQQEBAYFBgsGBgsYEA0QGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgYGBgY\r\n GBgYGBgYGBgYGBj/wAARCAEsASwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAw\r\n QFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0Kx\r\n wRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3\r\n R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW\r\n 19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQ\r\n oL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAV\r\n YnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eH\r\n l6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna\r\n 4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD8/wCiiigAooooAKKKKACiiigAooooAK\r\n KKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigA\r\n ooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKA\r\n CiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAoooo\r\n AKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiii\r\n gAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKK\r\n KACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAoo\r\n ooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACi\r\n iigAoord8HeDfEvj7xnY+FfCWkz6nqt7II4reEfmzHoqjqWOAByaAKOi6Lq3iPxBZ6FoWn3Goa\r\n leyrBbWtuheSV2OAqgdTXp/wAYv2bPid8EtL0rVPF+nQSafqEa/wCmWMnnRW85GTbyNj5XHr91\r\n sHaTg4/Rz9mj9lrw38CdBXVtQMGr+NLuHZd6mBmO3U9YbfIyqdMseXxzgYUe5eIPD+i+KvDF94\r\n d8Rabb6lpd9EYLm0uF3JIh7EfqCOQQCMEUAfgnRX07+1B+yVrvwZ1OfxX4UjudW8DTSZE2C82m\r\n E9EnIHKZOFk6HgNg43fMVABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRR\r\n QAUUUUAFFFFABRRRQAUUUUAFFFFABRRXpHwY+CfjT44ePk8O+FLUJbxbX1DU5gfIsYicbnPdjz\r\n tQctg9gSADH+Gnwx8Y/Fnx7a+EvBelveXsxDSynIhtY8gNLK/wDCgz16ngAEkCv1s/Z//Z48If\r\n AXwX9j0tF1DxBdxgalrcke2S4PXYgyfLiB6KOuAWya3fg58F/BfwS8AReGvCdkDK4D32pTKPtF\r\n 9IP45GHYZO1Rwo6dyfRaACiiigCvfWNnqWm3Gn6jaw3dpcRtDNbzoHjlRhhlZTwQQSCDX5pftX\r\n /sc3ngCW9+InwwsprvwoS099pifPJpQ6lk7vB+ZQdcryP01pHRXQo6hlIwQRkEUAfgFRX33+1h\r\n +xaYvtvxK+DelFk+afU/DdshJBJy0tqo7ckmIdOq/wB0fApBViCCCOxoASiiigAooooAKKKKAC\r\n iiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAoor6J/Zl/ZX8RfHPXF1rV\r\n vtGkeCbWTFxqOzD3hB5ht88FuoL8hPc8UAc5+z5+zp4u+PXjP7Np6vp3h2zdf7S1qVCUiH/POP\r\n s8pHReg6sQMZ/Wv4cfDbwj8KfANp4Q8GaWtlYW4yzN80txIfvSyvj53Pc/QAAAAaXhLwj4c8C+\r\n D7Lwt4T0i30vSbJNkFrAOFGckknlmJySxJJJyTW3QAUUUUAFFFFABRRRQAda+Lf2rP2MrXxql7\r\n 8RPhRYRWviXma/0aIBItSJOWkj6BJuckdH9m+99pUUAfgNc21zZXs1neQS29xC7RywyqUeN1OC\r\n rKeQQQQQelRV+rP7Uf7Iuj/GGyuPGHgyO20vxzGgLFj5cGqKo+5L/dkxwsnsA3GCv5ba5oWseG\r\n vEV5oOv6bc6bqVnIYbi0uYykkTjsQf8kc0AZ9FFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAB\r\n RRRQAUUUUAFFFFABRRRQAUUV9I/sW/CDwj8XfjxdWvjOGW707RrD+0hYg4junEqIEl7lPmJKjG\r\n cAHjIIBv8A7LH7H+p/Fme28cePIrjTfBKOHgiB2TasQ3Kp3SHggydT0Xuy/qDpGj6VoGhWui6J\r\n p9tp+n2kYht7W1jEccSDoqqOAKswQQ2ttHbW0SRQxKESONQqooGAABwAB2qSgAooooAKKKKACi\r\n iigAooooAKKKKACvAf2kf2XfC/x38PtqNr5Gj+MrWLbZ6sE4mABxDcActHk8N95OoyMqffqKAP\r\n wi8beCPFHw78bXvhLxhpM2matZttlglwcg8hlYcMpHIYZBFc9X7F/tSfBjwV8UvgjrOqa/ZmLV\r\n 9B065v9P1O3AE0RjiaTyycfNGxXlT9Rg81+Oh60AFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFF\r\n FFABRRRQAUUUUAFFFFABX2h/wTe/5L34r/7F/wD9uYq+L6+z/wDgnAwT48eLGYgKPD5JJ6D/AE\r\n mKgD9L6K888R/Hf4NeE7o2viD4m+GLO5Bw1udQjkkX6ohJH4iuYi/a4/ZzmufIT4qaSH55eKdF\r\n 4/2jGB+tAHtVFcP4Y+Mnwp8Z3gs/C3xE8NardEAi2ttQjaU5/wBjO79K7jIoAKKKKACiiigAoo\r\n ooAKKKKACiiigDj/ix/wAkD8b/APYAv/8A0mkr8Mj1/Cv3N+LH/JA/G/8A2AL/AP8ASaSvwyPX\r\n 8KAEooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKsW9/e2cM8VreTwR3\r\n CeXMkUjKJFznawB5GQDg1XooAXJ9cfSjcfU0lFAChmDbgSCOc17P8ADL9qj40/C24gi0jxbcan\r\n pUZGdJ1km7tyv91dx3xj/cZa8XooA/Xr4Aftb+AfjdHDolwV8O+LtnzaRcyZW5IGS1vJx5g77T\r\n hhzwQM19CV+A1rdXNlew3lncS29xC6yRTROUeNgchlYcgg8giv0/8A2Qv2sU+KdpB8OvH1wsfj\r\n O3hJtrwgKurRoMk+gmUAlh0YAsOhAAPrqiiigAooooAKKKKACiiigDj/AIsf8kD8b/8AYAv/AP\r\n 0mkr8Mj1/Cv3N+LH/JA/G//YAv/wD0mkr8Mj1/CgBKKKKACiiigAooooAKKKKACiiigAooooAK\r\n KKKACiiigAooooAKKKKACiip7Ozu9R1GCwsLaW5uriRYYYIULvI7HCqqjkkkgADrmgCCjB9DX6\r\n E/BX/gnvpTeH7TXvjRqF41/KPMOgadMI44QRws0wyzN6hCADxk171d/sYfs3XWlNZD4cRW+VCi\r\n eDULpZVx33eYefrmgD8fKK+0v2hf2EtQ8C+Hb3xp8K9QvNb0i0Vp7vSLsBru3jGSXjZQBKqjqM\r\n BgBn5ucfFvQ0AFaGg65q3hnxNYeINCvpbHUrCdLm2uYjhopFOVYfiOnfpWfRQB+2/wJ+Kdl8Y/\r\n gTofji3EUd3PF5OoW8Z4t7pPllTHYZ+Zc/wstej1+cX/AATj8f3Fl8QvE3w2ubhjZ6jaDVbWNm\r\n G1J4iqSbR6sjqT7RV+jtABRRRQAUUUUAFFFFAHH/Fj/kgfjf8A7AF//wCk0lfhkev4V+5vxY/5\r\n IH43/wCwBf8A/pNJX4ZHr+FACUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAU\r\n UUUAFfZv8AwTw+HGn+I/i9rnj3VLRZ18N28cdlvGVS5n3jeB3Kxo+PTfnqBXxlX3v/AME1vEdj\r\n Fqnj3wnIwW9uIrTUIRnl44zJG/HsZI/++qAP0HooooACMivxy/a3+HGn/DL9qnX9H0a3FvpV+I\r\n 9Vs4FXAiSYEsi/7IkEgGOgwO1fsb2r8oP29vFNn4j/AGurmxs5o5V0TTLfTJGjzxJl5mUnuQZg\r\n Dj0x1FAHzBRRRQB7j+x/qsukftp+BZ4skTXcto4B6rLBIh/mD+FfsYOVBr8Z/wBlCCW5/bL+H8\r\n cKF2Gp+YR/srG7MfwAJr9mF+6PpQAtFFFABRRRQAUUUUAcf8WP+SB+N/8AsAX/AP6TSV+GR6/h\r\n X7U/tJeKLXwh+yh481e6nERfSJ7KE9zNOvkxgf8AApB+tfiqetABRRRQAUUUUAFFFFABRRRQAU\r\n UUUAFFFFABRRRQAUUUUAFFFFABRRRQAV1/ww+I/iH4T/FLSvHPhmVVvbCTLQyZ8u4iYYeJx3Vl\r\n JHtwRyBXIUUAfs98F/2kvhp8a9DgfQtWhsNd2D7ToN7Kq3MTY52Zx5qejr7ZAPFev5FfgLHLJD\r\n KssTsjqQyspwVPqD2rbuPG3jK70mPSrrxZrk9hHxHaS38zRJ9ELYH5UAfqV+0D+2H4B+FGg3uj\r\n +F9Ts/EnjJkKQWdq/mwWjkcPcSLxgdfLB3HgfKDmvyi1XVNQ1vXLzWNVu5bu+vJnuLi4lOXlkd\r\n izMT6kkmqlFABRRRQB9T/sE6VpLftLT+K9c1LT7C10PTJXjlvLhIszzYiULuIydhlP4V+m3/Ce\r\n eCP+hw0D/wAGMP8A8VX4RA4pdx9vyoA/dz/hPPBH/Q4aB/4MYf8A4qj/AITzwR/0OGgf+DGH/w\r\n CKr8I9x9vyo3H2/KgD93P+E88Ef9DhoH/gxh/+Ko/4TzwR/wBDhoH/AIMYf/iq/CPcfb8qNx9v\r\n yoA/dz/hPPBH/Q4aB/4MYf8A4qua8X/Hr4O+BdLe98R/ETQINql1t4LtbieQD+7FGWdvyr8SNx\r\n 9vyoyf/wBVAH0f+1R+1Hf/AB11+PQdAin07wVp03m21vNgS3koBXz5QPu4BIVMnAJJ5PHzfRRQ\r\n AUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFF\r\n ABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUU\r\n UAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRR\r\n RQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFF\r\n FFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAU\r\n UUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFAB\r\n RRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUA\r\n FFFFABRRRQAUUUUAf/2Q==";

  var ALL = 'vivint-sales-contacts';
  /* Admin edits and order (Ethan 2026-12-16): BASE is the built-in list above; DEPTS becomes BASE with the changes admins saved
     (corp_contacts, kept on this device in shpd_cc) laid over it, in the order they set. CUST: teams whose details differ from the
     built-in ones (their Save card is made here, not the static file). FAV: this person's favorites (shpc_ccfav_<user>, user_prefs cc_fav). */
  var EYE1 = '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>', EYE0 = EYE1 + '<path d="M4 4l16 16"/>';
  var BASE = DEPTS, ALLD = DEPTS, BASEF = {}, CUST = {}, FAV = {}, ROWS = [], TRASH = [];
  BASE.forEach(function (d) { BASEF[d.f] = d; });
  var ALLC = false;   /* (true once there is a list: Save all's card is made here) */
  try { ROWS = JSON.parse(localStorage.getItem('shpd_cc') || '[]') || []; } catch (e) { ROWS = []; }
  favLoad(); build();
  var IC = {
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    text: '<path d="M4 5h16v11H9l-5 4V5z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    add: '<circle cx="10" cy="8" r="4"/><path d="M3 20a7 7 0 0 1 12.2-4.7M19 14v6M16 17h6"/>',
    book: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5A6.5 6.5 0 0 1 21.5 20"/>',
    srch: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', chev: '<path d="M6 9l6 6 6-6"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>'
  };
  var svg = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[k] + '</svg>'; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fmt = function (d) { return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6); };
  /* real vCards only where the files are served as text/vcard: GitHub Pages (Safari + Home Screen app) and local testing */
  var realHost = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$|^\[::1\]$|\.localhost$|\.test$/.test(location.hostname) && !/[?&]vcf=0/.test(location.search); /* ?vcf=0 previews the artifact (Copy) mode */
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  var total = DEPTS.reduce(function (n, d) { return n + d.c.length + d.t.length + d.e.length; }, 0);

  /* ---- sheet ---- */
  function act(k, href, lab, val, aria) {
    return '<a class="mc-a k-' + k + '" href="' + href + '"' + (k === 'w' ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + esc(aria) + '"><i>' + svg(k === 'c' ? 'phone' : k === 't' ? 'text' : k === 'w' ? 'web' : 'mail') + '</i><span><small>' + lab + '</small><b>' + esc(val) + '</b></span></a>';
  }
  /* collapsed: name + one row of equal buttons (Call / Text / Email / Save, only the ones it has); tap the card to
     expand the full list (every number and email on its own line). Two of a kind (Friends & Family's emails): the
     button expands the card instead of guessing. */
  function btn(k, list, href, lab, n) {
    var many = list.length > 1;
    return '<a class="mc-b k-' + k + '"' + (many ? ' role="button" data-x="1"' : ' href="' + href(list[0]) + '"') + ' aria-label="' + esc(lab + ' ' + n + (many ? ', ' + list.length + ' options' : '')) + '">' + svg(k === 'c' ? 'phone' : k === 't' ? 'text' : 'mail') + '<span>' + lab + (many ? ' <em>' + list.length + '</em>' : '') + '</span></a>';
  }
  function cardHtml(d, i) {
    var q = [d.n, d.d || '', d.w || ''].concat(d.c, d.t, d.e, d.c.length ? 'call phone' : '', d.t.length ? 'text sms' : '', d.e.length ? 'email' : '').join(' ').toLowerCase();
    var tel = function (p) { return 'tel:+1' + p; }, sms = function (p) { return 'sms:+1' + p; }, ml = function (m) { return 'mailto:' + m; };
    /* data-f: the team's key (favorites, admin edits and order); the star is this person's favorite; the grip shows in admin Edit */
    var fv = !!FAV[d.f];
    return '<article class="mc-c' + (d.s ? ' star' : '') + (fv ? ' fav' : '') + (d.x ? ' off' : '') + '" style="--i:' + Math.min(i, 14) + '" data-f="' + esc(d.f) + '" data-q="' + esc(q) + '" data-k="' + (d.c.length ? 'c' : '') + (d.t.length ? 't' : '') + (d.e.length ? 'e' : '') + '">' +
      '<button class="mc-h" type="button" aria-expanded="false"><h3><span>' + esc(d.n) + '</span>' + (d.x ? '<em class="mc-hid">Hidden</em>' : '') + '</h3>' + svg('chev') + '</button>' +
      '<button class="mc-eye" type="button" aria-pressed="' + !d.x + '" aria-label="' + esc((d.x ? 'Show ' + d.n + ' to everyone' : 'Hide ' + d.n + ' from everyone else')) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + (d.x ? EYE0 : EYE1) + '</svg></button>' +
      '<button class="mc-fav" type="button" aria-pressed="' + fv + '" aria-label="' + esc((fv ? 'Remove ' + d.n + ' from favorites' : 'Add ' + d.n + ' to favorites')) + '">' + svg('star') + '</button>' +
      '<button class="mc-grip" type="button" tabindex="-1" aria-label="' + esc('Drag to move ' + d.n) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg></button>' +
      /* what to contact them for, and the keys to press after dialing a shared number */
      (d.p || d.d ? '<div class="mc-d">' + (d.p ? '<span class="mc-p">' + svg('phone') + 'Then press ' + esc(d.p) + '</span>' : '') + (d.d ? '<p>' + esc(d.d) + '</p>' : '') + '</div>' : '') +
      '<div class="mc-bs">' +
        (d.c.length ? btn('c', d.c, tel, 'Call', d.n) : '') + (d.t.length ? btn('t', d.t, sms, 'Text', d.n) : '') + (d.e.length ? btn('e', d.e, ml, 'Email', d.n) : '') +
        (d.w ? '<a class="mc-b k-w" href="' + esc(d.w) + '" target="_blank" rel="noopener" aria-label="' + esc('Website for ' + d.n) + '">' + svg('web') + '<span>Site</span></a>' : '') +
        '<a class="mc-b mc-sv" href="#" data-f="' + esc(d.f) + '" data-n="' + esc(d.n) + '" aria-label="Save ' + esc(d.n) + ' to Contacts">' + svg('add') + '<span>Save</span></a>' +
      '</div>' +
      '<div class="mc-dw"><div class="mc-as">' +
      d.c.map(function (p) { return act('c', tel(p), d.p ? 'Call, then ' + d.p : 'Call', fmt(p), 'Call ' + d.n + ' ' + fmt(p) + (d.p ? ', then press ' + d.p : '')); }).join('') +
      d.t.map(function (p) { return act('t', sms(p), 'Text', fmt(p), 'Text ' + d.n + ' ' + fmt(p)); }).join('') +
      d.e.map(function (m) { return act('e', ml(m), 'Email', m, 'Email ' + d.n + ' ' + m); }).join('') +
      (d.w ? act('w', d.w, 'Website', d.w.replace(/^https?:\/\//, ''), 'Open ' + d.w) : '') +
      '</div></div></article>';
  }
  var el = document.createElement('div');
  el.className = 'mc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Contacts'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'mcT'); el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="mc-scrim"></div><div class="mc-pn">' +
    '<div class="mc-hd"><i class="mc-grab" aria-hidden="true"></i>' +
      '<div class="mc-top"><h2 id="mcT">Contacts<small>' + DEPTS.length + ' teams</small></h2>' +
      '<a class="mc-all" href="#" data-f="' + ALL + '" data-n="Vivint Sales Contacts" aria-label="Save all ' + total + ' numbers and emails to Contacts as one contact">' + svg('add') + '<span>Save all</span></a>' +
      '<button class="mc-x" type="button" aria-label="Close">' + svg('x') + '</button></div>' +
      '<div class="mc-bar"><label class="mc-q">' + svg('srch') + '<input type="search" placeholder="Search teams, numbers, emails" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Search contacts"><button class="mc-clr" type="button" aria-label="Clear search">' + svg('x') + '</button></label></div>' +
      '<div class="mc-f" role="tablist" aria-label="Show"><i class="mc-th"></i>' +
        [['', 'All'], ['c', 'Call'], ['t', 'Text'], ['e', 'Email']].map(function (f) { return '<button type="button" role="tab" data-f="' + f[0] + '" aria-selected="' + (f[0] ? 'false' : 'true') + '">' + f[1] + '</button>'; }).join('') +
      '</div></div>' +
    '<div class="mc-ls"><div class="mc-gr">' + DEPTS.map(cardHtml).join('') + '</div><p class="mc-no" hidden>No matches</p>' +
    '<p class="mc-ft">Call numbers are call only. Text numbers are text only.</p></div></div>';
  document.body.appendChild(el);
  var $ = function (s) { return el.querySelector(s); };
  var pn = $('.mc-pn'), ls = $('.mc-ls'), inp = $('input'), cards = Array.prototype.slice.call(el.querySelectorAll('.mc-c')), opener = null, filt = '';

  /* ---- expand / collapse (one open at a time) ---- */
  function setOpen(c, on) {
    if (!c || c.classList.contains('open') === on) return;
    c.classList.toggle('open', on); c.querySelector('.mc-h').setAttribute('aria-expanded', String(on));
    c.querySelectorAll('.mc-a').forEach(function (a) { a.tabIndex = on ? 0 : -1; });
  }
  function toggle(c) {
    var on = !c.classList.contains('open');
    cards.forEach(function (o) { if (o !== c) setOpen(o, false); });
    setOpen(c, on);
    if (on) setTimeout(function () { /* keep the opened card in view */
      var r = c.getBoundingClientRect(), L = ls.getBoundingClientRect(), over = r.bottom - (L.bottom - 70);
      if (over > 0) ls.scrollBy({ top: Math.min(over, r.top - L.top - 8), behavior: reduce && reduce.matches ? 'auto' : 'smooth' });
    }, 380);
  }
  el.querySelectorAll('.mc-a').forEach(function (a) { a.tabIndex = -1; });
  el.addEventListener('click', function (e) {
    var c = e.target.closest('.mc-c'); if (!c) return;
    var b = e.target.closest('a, button:not(.mc-h)');
    if (b && !b.dataset.x) return;          /* a real action (Call / Text / Email / Save / a list line) */
    if (b && b.dataset.x) { e.preventDefault(); if (!c.classList.contains('open')) toggle(c); return; }
    toggle(c);
  });

  /* ---- search + filter ---- */
  function apply() {
    if (el.classList.contains('pc')) { pcRender(); return; }   /* Customers / Prospects / Recruits: their own list (below) */
    var q = inp.value.trim().toLowerCase(), qd = q.replace(/\D/g, ''), n = 0;
    var useDigits = qd.length >= 3 && /^[\d\s()+.-]+$/.test(q);
    cards.forEach(function (c) {
      var t = c.dataset.q, hit = (!filt || c.dataset.k.indexOf(filt) >= 0) && (!q || t.indexOf(q) >= 0 || (useDigits && t.indexOf(qd) >= 0));
      if (c.hidden === hit) c.hidden = !hit; if (hit) n++;
    });
    $('.mc-no').hidden = n > 0 || !cards.length; el.classList.toggle('q', !!q);   /* (no teams yet: the list says it is loading) */
    if (q && n === 1) { var only = cards.filter(function (c) { return !c.hidden; })[0]; if (!only.classList.contains('open')) toggle(only); }
  }
  inp.addEventListener('input', apply);
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
  $('.mc-clr').addEventListener('click', function () { inp.value = ''; apply(); inp.focus(); });
  var segs = Array.prototype.slice.call(el.querySelectorAll('.mc-f button')), th = $('.mc-th');
  function thumb() { var b = el.querySelector('.mc-f [aria-selected="true"]'); if (!b || !b.offsetWidth) return; th.style.width = b.offsetWidth + 'px'; th.style.transform = 'translateX(' + b.offsetLeft + 'px)'; }
  segs.forEach(function (b) { b.addEventListener('click', function () { segs.forEach(function (o) { o.setAttribute('aria-selected', String(o === b)); }); filt = b.dataset.f; thumb(); apply(); ls.scrollTop = 0; }); });

  /* ---- open / close ---- */
  function open(from) {
    if (el.classList.contains('on')) return;
    if (window.shpcToolOff && shpcToolOff('calls')) return;   /* (turned off for this person in Admin > People) */
    opener = from || null; el.classList.add('on'); if (window.SHPNav && SHPNav.sheet) SHPNav.sheet(true); else document.documentElement.classList.add('shp-sheet'); el.setAttribute('aria-hidden', 'false'); ls.scrollTop = 0;
    requestAnimationFrame(thumb); pcOpened();
    setTimeout(function () { (matchMedia('(hover: hover)').matches ? inp : $('.mc-x')).focus({ preventScroll: true }); }, 80);
  }
  function close() {
    if (!el.classList.contains('on')) return;
    if (document.activeElement === inp) inp.blur();
    pcLay(null, true);
    el.classList.remove('on'); if (window.SHPNav && SHPNav.sheet) SHPNav.sheet(false); else document.documentElement.classList.remove('shp-sheet'); el.setAttribute('aria-hidden', 'true'); pn.style.transform = ''; pn.style.transition = ''; $('.mc-scrim').style.opacity = '';
    if (opener) opener.focus({ preventScroll: true });
  }
  /* list: the teams as they are now (the admins' changes on top); find: open Corporate with one team searched (search, connect/search.js) */
  window.shpcContacts = { open: open, close: close, list: function () { return DEPTS; },
    find: function (n) { open(document.activeElement); if (!el.classList.contains('on')) return; window.shpcContacts.section('corp'); inp.value = n; apply(); } };
  function leave() { if (ceKeep()) return false; close(); return true; }   /* (X, a tap outside, a swipe down: a half-edited team asks first) */
  $('.mc-x').addEventListener('click', leave); $('.mc-scrim').addEventListener('click', leave);
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && el.classList.contains('on')) { if (pcBack()) return; close(); } });
  addEventListener('resize', function () { if (el.classList.contains('on')) thumb(); });
  document.querySelectorAll('[data-more-contacts]').forEach(function (b) { b.addEventListener('click', function () { open(b); }); });

  /* ---- swipe down to close: from the header anywhere, from the list when it is scrolled to the top ---- */
  var y0 = 0, x0 = 0, t0 = 0, dy = 0, mode = 0; /* 0 undecided, 1 dragging, -1 not ours */
  pn.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { mode = -1; return; }
    var inHd = !!e.target.closest('.mc-hd'), inCtl = !!e.target.closest('input, .mc-f');
    if (e.target.closest('.pc-lay, .pc-sec, .mc-grip, .mc.cce .mc-ls')) { mode = -1; return; }   /* the contact form and the section switch keep their own touches */
    mode = (inHd && !inCtl) || (!inHd && ls.scrollTop <= 0) ? 0 : -1;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = Date.now(); dy = 0;
  }, { passive: true });
  pn.addEventListener('touchmove', function (e) {
    if (mode < 0) return;
    var d = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (mode === 0) { if (Math.abs(d) < 8 && Math.abs(dx) < 8) return; if (d <= 0 || Math.abs(dx) > d) { mode = -1; return; } mode = 1; pn.style.transition = 'none'; if (document.activeElement === inp) inp.blur(); }
    e.preventDefault(); dy = Math.max(0, d);
    pn.style.transform = 'translate3d(0,' + dy + 'px,0)'; $('.mc-scrim').style.opacity = String(Math.max(0, 1 - dy / (pn.offsetHeight * .9)));
  }, { passive: false });
  function end() {
    if (mode !== 1) { mode = -1; return; } mode = -1;
    var v = dy / Math.max(1, Date.now() - t0);
    pn.style.transition = ''; $('.mc-scrim').style.opacity = '';
    if (dy > Math.min(140, pn.offsetHeight * .22) || (v > .55 && dy > 30)) { if (!leave()) pn.style.transform = ''; } else pn.style.transform = '';
  }
  pn.addEventListener('touchend', end); pn.addEventListener('touchcancel', end);

  /* ---- Save / Save all: the card (.vcf) is made here from the team's row and handed to iOS through the share sheet (Contacts is
     one of its choices), or downloaded where there is no share sheet.
     The claude.ai artifact copy can't hand over a vCard (no text/vcard, no downloads), so there Save becomes Copy. */
  function blob(f, name) {
    var txt = VCF[f]; if (!txt) return false; txt = txt.replace('@PHOTO', VCF_PHOTO);   /* the house photo is kept once */
    var fn = (f === ALL ? 'Vivint Sales Contacts' : 'Vivint - ' + name) + '.vcf';
    try {
      var file = new File([txt], fn, { type: 'text/vcard' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(function () {}); return true; }
    } catch (e) {}
    try {
      var u = URL.createObjectURL(new Blob([txt], { type: 'text/vcard;charset=utf-8' })), a = document.createElement('a');
      a.href = u; a.download = fn; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000); return true;
    } catch (e) { return false; }
  }
  function plain(d) {
    return ['Vivint – ' + d.n].concat(d.c.map(function (p) { return 'Call: ' + fmt(p); }), d.t.map(function (p) { return 'Text only: ' + fmt(p); }), d.e.map(function (m) { return 'Email: ' + m; })).join('\n');
  }
  function copy(txt, done) { /* done(true) only once the text is really on the clipboard */
    function legacy() {
      var ok = false, ta = document.createElement('textarea');
      ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, txt.length);
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove(); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { done(true); }, legacy);
    else legacy();
  }
  function toast(msg) { var t = document.querySelector('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 2600); }
  function flash(b, label) { /* pressed -> done: the small tile buttons swap their icon for a check, Save all also says it */
    var s = b.querySelector('span'), ic = b.querySelector('svg'), tile = b.classList.contains('mc-b');
    if (!b._l) { b._l = s.textContent; b._i = ic.outerHTML; }
    b.classList.add('go'); clearTimeout(b._t);
    if (tile) ic.outerHTML = svg('ok'); else s.textContent = label;
    b._t = setTimeout(function () { b.classList.remove('go'); s.textContent = b._l; b.querySelector('svg').outerHTML = b._i; }, 1400);
  }
  if (!realHost) {
    el.classList.add('cp');
    el.querySelectorAll('.mc-sv, .mc-all').forEach(function (b) {
      b.removeAttribute('href'); b.removeAttribute('target'); b.setAttribute('role', 'button'); b.tabIndex = 0;
      b.querySelector('svg').outerHTML = svg('copy');
      b.querySelector('span').textContent = b.classList.contains('mc-all') ? 'Copy all' : 'Copy';
      b.setAttribute('aria-label', 'Copy ' + b.dataset.n + ' details');
    });
    $('.mc-ft').textContent = 'Save to Contacts works in the installed app. Here, Copy puts the numbers and emails on your clipboard.';
  }
  el.addEventListener('click', function (e) {
    var b = e.target.closest('.mc-sv, .mc-all'); if (!b) return;
    if (!realHost) {
      e.preventDefault();
      var txt = b.dataset.f === ALL ? DEPTS.map(plain).join('\n\n') : plain(DEPTS.filter(function (d) { return d.f === b.dataset.f; })[0]);
      copy(txt, function (ok) { if (ok) flash(b, 'Copied'); else toast('Save to Contacts works in the installed app'); });
      return;
    }
    flash(b, 'Opening…');
    e.preventDefault(); blob(b.dataset.f, b.dataset.n);   /* (the card is made here, from the team's row) */
  });
  el.addEventListener('keydown', function (e) { var b = e.target.closest && e.target.closest('.cp .mc-sv, .cp .mc-all'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); b.click(); } });
  addEventListener('pageshow', function (e) { if (e.persisted) el.querySelectorAll('.go').forEach(function (b) { clearTimeout(b._t); b.classList.remove('go'); b.querySelector('span').textContent = b._l; b.querySelector('svg').outerHTML = b._i; }); });

  /* ==== Customers / Prospects / Recruits: the rep's own contacts ====
     Next to Corporate, three sections of people the rep adds: name, phone, email, home address, notes. Call / Text / Email / Map
     on each card; Text opens Messages with that section's own saved message typed in ("@name" = their first name, "@me" = yours).
     Saved on this device first (local storage shpc_pc_<user>) and synced to the account (SHPData.contactsPull / contactsPush:
     Supabase personal_contacts, only the rep's own rows; Pulse later through SHPBackend.pcPull / pcPush, where a sale adds the
     customer by itself, source 'sale'). Messages: shpc_pct_<user> + user_prefs 'pc_tpl'. Last section: shpc_pcsec (this device).
     Import: Android Chrome's contact picker; iPhone / iPad have none for web apps, so a contact card (.vcf) shared from Contacts.
     Use my location: the device's position, turned into a street address by OpenStreetMap's Nominatim (free, one tap = one look-up). */
  var SEC = [['corp', 'Corporate'], ['customer', 'Customers', 'customer', 'Customer'], ['prospect', 'Prospects', 'prospect', 'Prospect'], ['recruit', 'Recruits', 'recruit', 'Recruit']];
  var SN = {}; SEC.forEach(function (x) { SN[x[0]] = x; });
  var TPL0 = {
    customer: 'Hi @name, it’s @me with Vivint. Thanks again for choosing us! Text me anytime you have a question about your system.',
    prospect: 'Hi @name, it’s @me with Vivint. Great meeting you today! When’s a good time to finish getting your home set up?',
    recruit: 'Hey @name, it’s @me. Great talking with you! When can we sit down this week and go over the opportunity with Vivint?'
  };
  IC.plus = '<path d="M12 5v14M5 12h14"/>';
  IC.imp = '<path d="M12 3v11M7.5 9.5 12 14l4.5-4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>';
  IC.msg = '<path d="M4 5h16v11H9l-5 4V5z"/><path d="M8 9.5h8M8 12.5h5"/>';
  IC.pin = '<path d="M12 21s-6.5-5.6-6.5-11A6.5 6.5 0 0 1 18.5 10c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>';
  IC.map = '<path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4z"/><path d="M9 4v14M15 6v14"/>';
  IC.back = '<path d="M15 5l-7 7 7 7"/>';
  IC.right = '<path d="M9 5l7 7-7 7"/>';
  IC.trash = '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>';
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  var PICK = 'contacts' in navigator && 'ContactsManager' in window;   /* Android Chrome only */
  function uid() { try { var s = JSON.parse(localStorage.getItem('shpd_sb') || 'null'); if (s && s.uid) return s.uid; } catch (e) {}
    try { var g = JSON.parse(localStorage.getItem('shp_gate') || 'null'); if (g && g.u) return String(g.u); } catch (e) {} return 'me'; }
  function lget(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
  function lput(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var store = null, storeU = null;
  function S() { var u = uid(); if (!store || storeU !== u) { storeU = u; store = lget('shpc_pc_' + u, null); if (!store || store.v !== 1 || !Array.isArray(store.rows)) store = { v: 1, rows: [], cur: null }; } return store; }
  function save() { if (store && storeU) lput('shpc_pc_' + storeU, store); }
  function tpls() { var t = lget('shpc_pct_' + uid(), null); return t && typeof t === 'object' ? t : { t: 0 }; }
  function tplOf(k) { var t = tpls(); return typeof t[k] === 'string' ? t[k] : TPL0[k]; }
  function newId() { if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach(function (x, i) { b[i] = Math.random() * 256 | 0; });
    b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; var h = [].map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20); }
  var now = function () { return new Date().toISOString(); };
  var digits = function (p) { return String(p || '').replace(/\D/g, ''); };
  function telOf(p) { var d = digits(p); if (!d) return ''; if (d.length === 10) return '+1' + d; if (d.length === 11 && d[0] === '1') return '+' + d; return (/^\s*\+/.test(p) ? '+' : '') + d; }
  function showPh(p) { var d = digits(p); if (d.length === 11 && d[0] === '1') d = d.slice(1); return d.length === 10 ? fmt(d) : String(p || '').trim(); }
  function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
  function myName() { var m = lget('shpc_me', null); return first(m && m.n); }
  function fill(t, c) { var a = first(c.name) || 'there', m = myName() || 'your Vivint rep'; return String(t || '').replace(/@name\b/gi, function () { return a; }).replace(/@me\b/gi, function () { return m; }).replace(/[ \t]{2,}/g, ' ').trim(); }
  function smsHref(c) { var to = telOf(c.phone), b = fill(tplOf(c.kind), c); return 'sms:' + to + (b ? (IOS ? '&' : '?') + 'body=' + encodeURIComponent(b) : ''); }
  function mapHref(a) { return (IOS ? 'https://maps.apple.com/?q=' : 'https://www.google.com/maps/search/?api=1&query=') + encodeURIComponent(a); }
  function initials(n) { var p = String(n || '').trim().split(/\s+/).filter(Boolean); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); }
  function day(iso) { try { return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' }); } catch (e) { return ''; } }

  /* ---- the header and list pieces (Corporate keeps everything it had) ---- */
  var sec = 'corp';
  var secEl = document.createElement('div'); secEl.className = 'pc-sec'; secEl.setAttribute('role', 'tablist'); secEl.setAttribute('aria-label', 'Contacts');
  secEl.innerHTML = '<i class="pc-th"></i>' + SEC.map(function (x) { return '<button type="button" role="tab" data-s="' + x[0] + '" aria-selected="false">' + x[1] + '</button>'; }).join('');
  $('.mc-top').insertAdjacentElement('afterend', secEl);
  var addB = document.createElement('button'); addB.type = 'button'; addB.className = 'pc-add'; addB.innerHTML = svg('plus') + '<span>Add</span>';
  $('.mc-top').insertBefore(addB, $('.mc-x'));
  var tools = document.createElement('div'); tools.className = 'pc-tools';
  tools.innerHTML = '<button class="pc-tb" type="button" data-a="imp" aria-label="Import from phone contacts">' + svg('imp') + '<span>Import</span></button>' +
    '<button class="pc-tb" type="button" data-a="tpl" aria-label="My text message">' + svg('msg') + '<span>My text</span></button>';
  $('.mc-bar').appendChild(tools);
  var gr = document.createElement('div'); gr.className = 'pc-gr'; gr.setAttribute('aria-live', 'polite');
  var emp = document.createElement('div'); emp.className = 'pc-emp';
  ls.insertBefore(gr, $('.mc-no')); ls.insertBefore(emp, $('.mc-no'));
  var small = $('#mcT small'), smallCorp = small ? small.textContent : '';
  var file = document.createElement('input'); file.type = 'file'; file.accept = '.vcf,text/vcard,text/x-vcard,text/directory'; file.multiple = true; file.hidden = true; el.appendChild(file);
  var secB = [].slice.call(secEl.querySelectorAll('button')), sth = secEl.querySelector('.pc-th');
  function sthumb() { var b = secEl.querySelector('[aria-selected="true"]'); if (!b || !b.offsetWidth) return; sth.style.width = b.offsetWidth + 'px'; sth.style.transform = 'translateX(' + b.offsetLeft + 'px)'; }
  function setSec(k, quiet) {
    if (!SN[k]) k = 'corp'; sec = k;
    secB.forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.s === k)); b.tabIndex = b.dataset.s === k ? 0 : -1; });
    el.classList.toggle('pc', k !== 'corp'); el.dataset.sec = k;
    inp.placeholder = k === 'corp' ? 'Search teams, numbers, emails' : innerWidth < 700 ? 'Search' : 'Search ' + SN[k][1].toLowerCase();
    addB.setAttribute('aria-label', 'Add a ' + (SN[k][2] || 'contact'));
    if (!quiet) { try { localStorage.setItem('shpc_pcsec', k); } catch (e) {} }
    sthumb(); if (k === 'corp') { if (small) small.textContent = smallCorp; requestAnimationFrame(thumb); } apply(); ls.scrollTop = 0;
  }
  secB.forEach(function (b) { b.addEventListener('click', function () { if (b.dataset.s !== sec) setSec(b.dataset.s); }); });
  secEl.addEventListener('keydown', function (e) { var i = secB.findIndex(function (b) { return b.dataset.s === sec; }), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return; e.preventDefault(); var b = secB[(i + d + secB.length) % secB.length]; setSec(b.dataset.s); b.focus(); });
  addEventListener('resize', function () { if (el.classList.contains('on')) sthumb(); });

  function list() { return S().rows.filter(function (r) { return !r.deleted && r.kind === sec; }).sort(function (a, b) { return (b.updated_at || '').localeCompare(a.updated_at || ''); }); }
  function cardP(c, i) {
    var sub = c.address || showPh(c.phone) || c.email || '';
    /* the same four spots on every card (Call, Text, Email, Map), so a thumb finds them without looking; what a contact lacks stays dimmed */
    var who = c.name || showPh(c.phone) || c.email || 'contact', off = function (k, ic, lab, cls) { return '<span class="mc-b ' + k + ' pc-off' + (cls || '') + '" aria-hidden="true">' + svg(ic) + '<span>' + lab + '</span></span>'; };
    var bs = (c.phone ? '<a class="mc-b k-c" href="tel:' + esc(telOf(c.phone)) + '" aria-label="' + esc('Call ' + who) + '">' + svg('phone') + '<span>Call</span></a>' : off('k-c', 'phone', 'Call')) +
      (c.phone ? '<a class="mc-b k-t pc-sms" href="' + esc(smsHref(c)) + '" aria-label="' + esc('Text ' + who) + '">' + svg('text') + '<span>Text</span></a>' : off('k-t', 'text', 'Text')) +
      (c.email ? '<a class="mc-b k-e" href="mailto:' + esc(c.email) + '" aria-label="' + esc('Email ' + who) + '">' + svg('mail') + '<span>Email</span></a>' : off('k-e', 'mail', 'Email')) +
      (c.address ? '<a class="mc-b k-w pc-map" href="' + esc(mapHref(c.address)) + '" target="_blank" rel="noopener" aria-label="' + esc('Map of ' + c.address) + '">' + svg('map') + '<span>Map</span></a>' : off('k-w', 'map', 'Map', ' pc-map'));
    return '<article class="pc-c k-' + c.kind + '" data-id="' + esc(c.id) + '" style="--i:' + Math.min(i, 14) + '">' +
      '<button class="pc-h" type="button" aria-label="' + esc('Open ' + (c.name || 'contact')) + '"><span class="pc-av" aria-hidden="true">' + esc(initials(c.name || c.email || '?')) + '</span>' +
        '<span class="pc-nm"><b>' + esc(c.name || showPh(c.phone) || c.email || 'No name') + (c.source === 'sale' ? '<em>' + svg('ok') + 'Sold</em>' : '') + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span>' + svg('right') + '</button>' +
      (c.notes ? '<p class="pc-nt">' + esc(c.notes) + '</p>' : '') +
      '<div class="mc-bs">' + bs + '</div>' + '</article>';
  }
  function pcRender() {
    if (sec === 'corp') return;
    var q = inp.value.trim().toLowerCase(), qd = q.replace(/\D/g, ''), all = list(), L = SN[sec];
    var hit = all.filter(function (c) { if (!q) return true; var t = [c.name, c.email, c.address, c.notes, c.phone].join(' ').toLowerCase(); return t.indexOf(q) >= 0 || (qd.length >= 3 && /^[\d\s()+.-]+$/.test(q) && digits(c.phone).indexOf(qd) >= 0); });
    el.classList.toggle('q', !!q);
    if (small) small.textContent = all.length ? all.length + ' ' + (all.length === 1 ? L[2] : L[1].toLowerCase()) : '';
    gr.innerHTML = hit.map(cardP).join('');
    $('.mc-no').hidden = !(all.length && !hit.length);
    emp.hidden = !!all.length;
    if (!all.length) emp.innerHTML = '<div class="pc-ei k-' + sec + '" aria-hidden="true">' + svg('book') + '</div><b>No ' + L[1].toLowerCase() + ' yet</b>' +
      '<p>Add the ' + L[1].toLowerCase() + ' you meet. Tap Text and your saved message is already typed in.</p>' +
      '<div class="pc-eb"><button class="pc-go" type="button" data-a="add">' + svg('plus') + 'Add ' + L[2] + '</button><button class="pc-alt" type="button" data-a="imp">' + svg('imp') + 'Import from phone</button></div>';
  }
  el.addEventListener('click', function (e) {
    var a = e.target.closest('[data-a]'); if (a && (a.closest('.pc-tools') || a.closest('.pc-emp'))) { var k = a.dataset.a; if (k === 'add') edit(null); else if (k === 'imp') importAsk(false); else if (k === 'tpl') tplOpen(); return; }
    if (e.target.closest('.pc-add')) { edit(null); return; }
    var c = e.target.closest('.pc-c'); if (!c || e.target.closest('a')) return;
    edit(c.dataset.id);
  });

  /* ---- layers inside the card: the contact form, your text message, import help ---- */
  function layer(cls, title, body, right) {
    var d = document.createElement('div'); d.className = 'pc-lay ' + cls; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title); d.hidden = true;
    d.innerHTML = '<div class="pc-lh"><button class="pc-bk" type="button" data-l="back">' + svg('back') + '<span>Cancel</span></button><h2>' + esc(title) + '</h2>' + (right || '<span class="pc-sp"></span>') + '</div><div class="pc-lb">' + body + '</div>';
    pn.appendChild(d); return d;
  }
  var layOn = null;
  function pcLay(d, quiet) {
    if (layOn === d) return; var old = layOn; layOn = d;
    if (old) { if (quiet && (old === ed || (old === im && im._ret === ed))) edSave(true); if (quiet && old === tp) tpSave(true); old.classList.remove('on'); setTimeout(function () { if (layOn !== old) old.hidden = true; }, quiet ? 0 : 380); }
    if (d) { d.hidden = false; d.scrollTop = 0; var b = d.querySelector('.pc-lb'); if (b) b.scrollTop = 0; void d.offsetWidth; d.classList.add('on'); setTimeout(function () { var f = d.querySelector('.pc-bk'); if (f) f.focus({ preventScroll: true }); }, 60); }
    el.classList.toggle('pc-layon', !!d);
  }
  /* Escape: one step back, and what was typed is saved (the Cancel button is the way to drop it) */
  function pcBack() {
    if (!layOn) return false; if (ceKeep()) return true;
    if (layOn === im && im._ret) { var r = im._ret; im._ret = null; pcLay(r); return true; }
    if (layOn === ed) edSave(true); else if (layOn === tp) tpSave(true); pcLay(null); return true;
  }

  /* the contact form */
  var KINDS = SEC.slice(1);
  var ed = layer('pc-ed', 'Contact',
    '<div class="pc-fl"><span id="pcKindL">Type</span><div class="pc-kind" role="radiogroup" aria-labelledby="pcKindL">' + KINDS.map(function (x) { return '<button type="button" role="radio" data-k="' + x[0] + '" aria-checked="false">' + x[3] + '</button>'; }).join('') + '</div></div>' +
    '<button class="pc-fill" type="button">' + svg('imp') + '<span>Import from phone</span></button>' +
    '<label class="pc-fl"><span>Name</span><input name="name" type="text" autocomplete="off" autocapitalize="words" maxlength="120" enterkeyhint="next"></label>' +
    '<label class="pc-fl"><span>Phone</span><input name="phone" type="tel" inputmode="tel" autocomplete="off" maxlength="40" enterkeyhint="next"></label>' +
    '<label class="pc-fl"><span>Email</span><input name="email" type="email" inputmode="email" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200" enterkeyhint="next"></label>' +
    '<div class="pc-fl"><label for="pcAdr">Home address</label><div class="pc-adr"><textarea id="pcAdr" name="address" rows="2" autocomplete="off" maxlength="300"></textarea>' +
      '<button class="pc-loc" type="button" aria-label="Use my location">' + svg('pin') + '</button></div></div><p class="pc-attr" hidden>Address from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>. Check the house number.</p>' +
    '<label class="pc-fl"><span>Notes</span><textarea name="notes" rows="5" maxlength="4000" placeholder="What you talked about, what they need, best time to reach them"></textarea></label>' +
    '<p class="pc-err" role="alert" hidden></p><p class="pc-meta"></p><button class="pc-del" type="button">' + svg('trash') + '<span>Delete contact</span></button>',
    '<button class="pc-save" type="button">Save</button>');
  var F = {}; ['name', 'phone', 'email', 'address', 'notes'].forEach(function (k) { F[k] = ed.querySelector('[name="' + k + '"]'); });
  var edId = null, edKind = 'customer', edBase = '', delArm = 0;
  function edVals() { var o = { kind: edKind }; Object.keys(F).forEach(function (k) { o[k] = F[k].value.trim(); }); return o; }
  function edSig() { return JSON.stringify(edVals()); }
  function setKind(k) { edKind = k; ed.querySelectorAll('.pc-kind button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.k === k)); }); }
  function err(m) { var p = ed.querySelector('.pc-err'); p.textContent = m || ''; p.hidden = !m; }
  function edit(id) {
    var c = id ? S().rows.filter(function (r) { return r.id === id; })[0] : null;
    edId = c ? c.id : null; setKind(c ? c.kind : sec === 'corp' ? 'customer' : sec);
    Object.keys(F).forEach(function (k) { F[k].value = c ? c[k] || '' : ''; });
    if (c && c.phone) F.phone.value = showPh(c.phone);
    ed.querySelector('h2').textContent = c ? (c.name || 'Contact') : 'New ' + SN[edKind][2];
    ed.setAttribute('aria-label', ed.querySelector('h2').textContent);
    ed.querySelector('.pc-del').hidden = !c; ed.querySelector('.pc-attr').hidden = true; err('');
    ed.querySelector('.pc-meta').textContent = c ? 'Added ' + day(c.created_at) + (c.updated_at && c.updated_at.slice(0, 10) !== (c.created_at || '').slice(0, 10) ? ' · Edited ' + day(c.updated_at) : '') + (c.source === 'sale' ? ' · From your sale' : '') : '';
    delArm = 0; ed.querySelector('.pc-del span').textContent = 'Delete contact';
    edBase = edSig(); pcLay(ed);
  }
  function edSave(auto) {
    var v = edVals(); if (edSig() === edBase) { if (!auto) pcLay(null); return true; }
    if (!v.name && !v.phone && !v.email && !(auto && (v.address || v.notes))) { if (auto) return false; err('Add a name, phone or email.'); F.name.focus(); return false; }
    if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { if (!auto) { err('That email doesn’t look right.'); F.email.focus(); return false; } }
    var s = S(), t = now(), c = edId ? s.rows.filter(function (r) { return r.id === edId; })[0] : null;
    if (!c) { c = { id: newId(), source: 'manual', created_at: t }; s.rows.push(c); }
    c.kind = v.kind; c.name = v.name; c.phone = v.phone; c.email = v.email; c.address = v.address; c.notes = v.notes; c.updated_at = t; c.deleted = false; c.dirty = 1;
    save(); edBase = edSig(); if (!auto) { if (c.kind !== sec) setSec(c.kind); else pcRender(); pcLay(null); toast('Saved'); } else pcRender(); pcSyncSoon(); return true;
  }
  ed.querySelector('.pc-kind').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { setKind(b.dataset.k); if (!edId) { ed.querySelector('h2').textContent = 'New ' + SN[edKind][2]; } } });
  ed.querySelector('.pc-save').addEventListener('click', function () { edSave(false); });
  ed.querySelector('.pc-del').addEventListener('click', function () {
    if (!edId) return; var b = this;
    if (!delArm) { delArm = 1; b.classList.add('arm'); b.querySelector('span').textContent = 'Tap again to delete'; clearTimeout(b._t); b._t = setTimeout(function () { delArm = 0; b.classList.remove('arm'); b.querySelector('span').textContent = 'Delete contact'; }, 3000); return; }
    var c = S().rows.filter(function (r) { return r.id === edId; })[0];
    if (c) { c.deleted = true; c.updated_at = now(); c.dirty = 1; ['name', 'phone', 'email', 'address', 'notes'].forEach(function (k) { c[k] = ''; }); save(); pcSyncSoon(); }
    edBase = edSig(); edId = null; b.classList.remove('arm'); pcRender(); pcLay(null); toast('Deleted');
  });
  ed.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); var all = [].slice.call(ed.querySelectorAll('input, textarea')), i = all.indexOf(e.target); if (all[i + 1]) all[i + 1].focus(); } });
  ed.querySelector('.pc-fill').addEventListener('click', function () { importAsk(true); });

  /* use my location -> street address (OpenStreetMap Nominatim: one look-up per tap, results kept for this visit) */
  var geoBusy = 0, geoAt = 0, geoMemo = {};
  ed.querySelector('.pc-loc').addEventListener('click', function () {
    var b = this; if (geoBusy || Date.now() - geoAt < 1500) return; err('');
    if (!navigator.geolocation) { err('This device can’t share its location. Type the address in.'); return; }
    geoBusy = 1; b.classList.add('busy'); b.setAttribute('aria-label', 'Finding your location');
    var done = function (msg) { geoBusy = 0; geoAt = Date.now(); b.classList.remove('busy'); b.setAttribute('aria-label', 'Use my location'); if (msg) err(msg); };
    navigator.geolocation.getCurrentPosition(function (p) {
      var la = p.coords.latitude.toFixed(5), lo = p.coords.longitude.toFixed(5), key = la + ',' + lo, W = window.SHPWhere;
      /* the app's general-location sharing (nav/shpnav.js SHPWhere): only the nearest city goes up */
      try { if (W) W.saw(p.coords.latitude, p.coords.longitude); } catch (e) {}
      var got = function (j) {
        var a = j && j.address; if (!a) { done('Couldn’t find an address here. Type it in.'); return; }
        var st = [a.house_number, a.road].filter(Boolean).join(' '), city = a.city || a.town || a.village || a.hamlet || a.suburb || '';
        var line = [st, city, [a.state, a.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        if (!line) { done('Couldn’t find an address here. Type it in.'); return; }
        geoMemo[key] = j; F.address.value = line; ed.querySelector('.pc-attr').hidden = false; done();
      };
      if (geoMemo[key]) { got(geoMemo[key]); return; }
      fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=en&lat=' + la + '&lon=' + lo)
        .then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(got, function () { done(navigator.onLine === false ? 'No connection. Type the address in.' : 'Couldn’t look up the address. Type it in.'); });
    }, function (e) {
      done(e && e.code === 1 ? (IOS ? 'Location is off for this app. Turn it on in Settings > Privacy & Security > Location Services > Safari Websites.' : 'Location is off for this app. Allow it in your browser settings.') : 'Couldn’t find your location. Type the address in.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });

  /* your text message, one per section */
  var tp = layer('pc-tp', 'My text',
    '<div class="pc-kind" role="radiogroup" aria-label="Section">' + KINDS.map(function (x) { return '<button type="button" role="radio" data-k="' + x[0] + '" aria-checked="false">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<label class="pc-fl"><span>Typed in for you when you tap Text</span><textarea name="tpl" rows="5" maxlength="600"></textarea></label>' +
    '<div class="pc-chips"><button type="button" data-ins="@name">' + svg('plus') + '<b>@name</b> their first name</button><button type="button" data-ins="@me">' + svg('plus') + '<b>@me</b> your first name</button></div>' +
    '<div class="pc-pv"><small>Preview</small><p class="pc-bub"></p></div><button class="pc-rst" type="button">Reset to the starter text</button>',
    '<button class="pc-save" type="button">Save</button>');
  var tpT = tp.querySelector('textarea'), tpKind = 'customer', tpDraft = {};
  function tpPaint() { tp.querySelectorAll('.pc-kind button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.k === tpKind)); }); tpT.value = tpDraft[tpKind]; tpPrev(); }
  function tpPrev() { tpDraft[tpKind] = tpT.value; tp.querySelector('.pc-bub').textContent = fill(tpT.value, { name: 'Jordan Smith' }) || ' '; }
  function tplOpen() { tpKind = sec === 'corp' ? 'customer' : sec; KINDS.forEach(function (x) { tpDraft[x[0]] = tplOf(x[0]); }); tpPaint(); pcLay(tp); }
  tp.querySelector('.pc-kind').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { tpKind = b.dataset.k; tpPaint(); } });
  tpT.addEventListener('input', tpPrev);
  tp.querySelector('.pc-chips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
    var s0 = tpT.selectionStart == null ? tpT.value.length : tpT.selectionStart, s1 = tpT.selectionEnd == null ? s0 : tpT.selectionEnd, v = tpT.value, ins = b.dataset.ins;
    if (s0 > 0 && !/\s/.test(v[s0 - 1])) ins = ' ' + ins; if (s1 < v.length && !/\s/.test(v[s1])) ins += ' ';
    tpT.value = v.slice(0, s0) + ins + v.slice(s1); tpT.focus(); tpT.setSelectionRange(s0 + ins.length, s0 + ins.length); tpPrev(); });
  tp.querySelector('.pc-rst').addEventListener('click', function () { tpT.value = TPL0[tpKind]; tpPrev(); });
  tp.querySelector('.pc-save').addEventListener('click', function () { tpSave(); });
  function tpSave(auto) {
    if (auto && !KINDS.some(function (x) { return tpDraft[x[0]] !== tplOf(x[0]); })) return;
    var t = tpls(); KINDS.forEach(function (x) { t[x[0]] = String(tpDraft[x[0]] || '').slice(0, 600); }); t.t = Date.now();
    lput('shpc_pct_' + uid(), t); if (window.SHPPrefs) SHPPrefs.set('pc_tpl', t); pcRender(); if (!auto) pcLay(null); toast('Message saved');
  }
  function tplPull() { if (!window.SHPPrefs || !SHPPrefs.get) return;
    SHPPrefs.get('pc_tpl').then(function (r) { var v = r && (r.v || r); if (!v || typeof v !== 'object' || !(+v.t > (+tpls().t || 0))) return; lput('shpc_pct_' + uid(), v); pcRender(); }, function () {}); }

  /* import: Android's contact picker, or a contact card (.vcf) from the Contacts app */
  var imFill = false;
  var im = layer('pc-im', 'Import',
    '<ol class="pc-steps"><li><span>In <b>Contacts</b>, open the person</span></li><li><span><b>Share Contact</b> › <b>Save to Files</b></span></li><li><span>Back here, <b>Choose contact file</b></span></li></ol>' +
    '<button class="pc-go pc-pick" type="button">' + svg('imp') + 'Choose contact file</button>' +
    '<p class="pc-tip">Many at once: in Contacts, hold a list › <b>Export</b> › Save to Files.</p>');
  im.querySelector('.pc-pick').addEventListener('click', function () { file.value = ''; file.multiple = !imFill; file.click(); });
  function importAsk(fillOne) {
    imFill = !!fillOne;
    if (PICK) { pickContacts(); return; }
    im.querySelector('.pc-tip').hidden = imFill;
    var back = layOn; pcLay(im); im._ret = back;
  }
  function pickContacts() {
    navigator.contacts.getProperties().then(function (have) {
      var want = ['name', 'tel', 'email', 'address'].filter(function (p) { return have.indexOf(p) >= 0; });
      return navigator.contacts.select(want, { multiple: !imFill });
    }).then(function (sel) { took((sel || []).map(function (c) {
      var a = (c.address || [])[0], ad = a ? [(a.addressLine || []).join(' '), a.city, [a.region, a.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : '';
      return { name: (c.name || [])[0] || '', phone: (c.tel || [])[0] || '', email: (c.email || [])[0] || '', address: ad };
    })); }, function () {});
  }
  file.addEventListener('change', function () {
    var fs = [].slice.call(file.files || []); if (!fs.length) return;
    Promise.all(fs.map(function (f) { return f.text ? f.text() : new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(String(r.result || '')); }; r.readAsText(f); }); }))
      .then(function (txts) { var cs = []; txts.forEach(function (t) { cs = cs.concat(parseVcf(t)); }); if (!cs.length) { toast('No contact found in that file'); return; } took(cs); });
  });
  var LIM = { name: 120, phone: 40, email: 200, address: 300, notes: 4000 };   /* the database's limits (supabase.sql) */
  function fit(r) { Object.keys(LIM).forEach(function (k) { r[k] = String(r[k] || '').trim().slice(0, LIM[k]); }); return r; }
  function took(cs) {
    cs = cs.filter(function (c) { return c.name || c.phone || c.email; }); if (!cs.length) return;
    if (imFill) {   /* fill the open form (only empty boxes) */
      var c = fit(cs[0]); ['name', 'phone', 'email', 'address', 'notes'].forEach(function (k) { if (c[k] && !F[k].value.trim()) F[k].value = k === 'phone' ? showPh(c[k]) : c[k]; });
      if (layOn !== ed) pcLay(ed); toast('Filled in from ' + (c.name || 'the contact')); return;
    }
    var s = S(), k = sec === 'corp' ? 'customer' : sec, t = now(), n = 0, dup = 0;
    cs.forEach(function (c) {
      var d = digits(c.phone).slice(-10), e = (c.email || '').toLowerCase();
      if (s.rows.some(function (r) { return !r.deleted && r.kind === k && ((d && digits(r.phone).slice(-10) === d) || (e && (r.email || '').toLowerCase() === e)); })) { dup++; return; }
      s.rows.push(fit({ id: newId(), kind: k, name: c.name, phone: c.phone, email: c.email, address: c.address, notes: c.notes, source: 'import', created_at: t, updated_at: t, deleted: false, dirty: 1 })); n++;
    });
    save(); if (k !== sec) setSec(k); else pcRender(); pcLay(null); pcSyncSoon();
    toast(n ? 'Added ' + n + ' ' + (n === 1 ? SN[k][2] : SN[k][1].toLowerCase()) + (dup ? ' (' + dup + ' already here)' : '') : 'Already in your ' + SN[k][1].toLowerCase());
  }
  /* vCard 2.1 / 3.0 / 4.0 (what iPhone, iPad and Android export): FN or N, the first TEL, EMAIL and ADR, NOTE */
  function parseVcf(txt) {
    var out = [], cur = null, raw = String(txt || '').replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n'), lines = [];
    for (var i = 0; i < raw.length; i++) { var ln = raw[i];   /* quoted-printable soft breaks ("=" at the end), only on those lines */
      if (/ENCODING=QUOTED-PRINTABLE/i.test(ln.split(':')[0])) while (/=$/.test(ln) && i + 1 < raw.length) ln = ln.slice(0, -1) + raw[++i];
      lines.push(ln); }
    var un = function (v) { return v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1'); };
    lines.forEach(function (ln) {
      var i = ln.indexOf(':'); if (i < 0) return; var head = ln.slice(0, i), val = ln.slice(i + 1), key = head.split(';')[0].replace(/^item\d+\./i, '').toUpperCase();
      if (/ENCODING=QUOTED-PRINTABLE/i.test(head)) { try { val = decodeURIComponent(val.replace(/%/g, '%25').replace(/=([0-9A-F]{2})/gi, '%$1')); } catch (e) {} }
      if (key === 'BEGIN' && /vcard/i.test(val)) { cur = { name: '', phone: '', email: '', address: '', notes: '', n: '' }; return; }
      if (!cur) return;
      if (key === 'END') { if (!cur.name) cur.name = cur.n; delete cur.n; out.push(cur); cur = null; return; }
      if (key === 'FN' && !cur.name) cur.name = un(val).trim();
      else if (key === 'N' && !cur.n) { var p = val.split(';').map(un); cur.n = [p[3], p[1], p[2], p[0], p[4]].filter(Boolean).join(' ').trim(); }
      else if (key === 'TEL' && !cur.phone) cur.phone = val.replace(/^tel:/i, '').replace(/[;,]?\s*(ext|x)\b.*$/i, '').trim();
      else if (key === 'EMAIL' && !cur.email) cur.email = val.trim();
      else if (key === 'ADR' && !cur.address) { var a = val.split(';').map(un).map(function (x) { return x.replace(/\n/g, ' ').trim(); }); cur.address = [[a[0], a[1], a[2]].filter(Boolean).join(' '), a[3], [a[4], a[5]].filter(Boolean).join(' ')].filter(Boolean).join(', '); }
      else if (key === 'NOTE' && !cur.notes) cur.notes = un(val).trim();
    });
    return out;
  }

  /* layer buttons: Cancel goes back (to the form, when import help was opened from it) */
  pn.addEventListener('click', function (e) { var b = e.target.closest('.pc-lay [data-l="back"]'); if (!b) return; var l = b.closest('.pc-lay');
    if (l === im && im._ret) { var r = im._ret; im._ret = null; pcLay(r); return; } if (l === ed) edBase = edSig(); pcLay(null); });

  /* ---- sync with the account: send this device's changes, then take what changed elsewhere (the newer edit wins) ---- */
  var syncing = 0, syncAgain = 0, syncOff = 0, syncT = 0;
  var ms = function (t) { return Date.parse(t || '') || 0; };   /* compare times as numbers: the device writes Z, the server +00:00 */
  function pcSyncSoon() { clearTimeout(syncT); syncT = setTimeout(pcSync, 900); }
  function pcSync() {
    var D = window.SHPData; if (syncOff || !D || !D.contactsPull || !D.me || !D.me()) return;
    if (syncing) { syncAgain = 1; return; } syncing = 1;
    var s = S(), u = storeU, dirty = s.rows.filter(function (r) { return r.dirty; }).map(fit), sent = {}, ch = 0;
    dirty.forEach(function (r) { sent[r.id] = r.updated_at; });
    var mine = function () { return uid() === u && store === s; };   /* still the same account and the same copy (another tab may have written one) */
    var keep = function () { if (mine()) lput('shpc_pc_' + u, s); };
    var fin = function () { syncing = 0; if (syncAgain) { syncAgain = 0; pcSyncSoon(); } };
    /* pull from a little before the last row seen: a slow write can land with an earlier time after the last pull; seeing a row twice is harmless */
    var pull = function (since, pages) { return D.contactsPull(since).then(function (rows) {
      if (!rows || !mine()) return; var by = {}; s.rows.forEach(function (r) { by[r.id] = r; });
      rows.forEach(function (x) {
        if (!s.cur || ms(x.synced_at) > ms(s.cur)) s.cur = x.synced_at;
        var l = by[x.id]; if (l && l.dirty && ms(l.updated_at) > ms(x.updated_at)) return;   /* this device's newer edit is still on its way up */
        if (l && !l.dirty && ms(l.updated_at) > ms(x.updated_at)) return;
        var n = { id: x.id, kind: x.kind, name: x.name || '', phone: x.phone || '', email: x.email || '', address: x.address || '', notes: x.notes || '', source: x.source || 'manual', ext_id: x.ext_id || null, deleted: !!x.deleted, created_at: x.created_at, updated_at: x.updated_at };
        if (l) { var same = Object.keys(n).every(function (k) { return k === 'updated_at' || k === 'created_at' ? ms(l[k]) === ms(n[k]) : l[k] === n[k]; }); if (!same || l.dirty) { Object.assign(l, n); delete l.dirty; ch = 1; } }
        else if (!n.deleted) { s.rows.push(n); by[n.id] = n; ch = 1; }
      });
      if (rows.length >= 1000 && pages < 20) return pull(rows[rows.length - 1].synced_at, pages + 1);   /* a new device with many contacts: keep going */
    }); };
    (dirty.length ? D.contactsPush(dirty) : Promise.resolve(null)).then(function () {
      if (!mine()) return null; s.rows.forEach(function (r) { if (r.dirty && sent[r.id] && r.updated_at === sent[r.id]) delete r.dirty; }); keep();
      return pull(s.cur ? new Date(ms(s.cur) - 15000).toISOString() : null, 0);
    }).then(function () {
      if (!mine()) return; var n0 = s.rows.length;
      s.rows = s.rows.filter(function (r) { return !(r.deleted && !r.dirty); });   /* removed everywhere: let it go */
      if (s.rows.length !== n0) ch = 1; keep(); if (ch && el.classList.contains('on')) pcRender();
    }).then(fin, function (e) {
      if (e && /PGRST205|42P01|does not exist|Could not find the table/i.test(e.message || '')) syncOff = 1;   /* the database isn't updated yet: this device keeps them, and tries again next visit */
      fin();
    });
  }
  addEventListener('online', pcSyncSoon);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && el.classList.contains('on')) pcSyncSoon(); });
  addEventListener('storage', function (e) { if (e.key && e.key.indexOf('shpc_pc_') === 0) { store = null; if (el.classList.contains('on')) pcRender(); } });
  function pcOpened() { requestAnimationFrame(sthumb); pcRender(); pcSync(); tplPull(); corpOpened(); }
  /* ==== Corporate: favorites for everyone, admin edits and order (Ethan 2026-12-16) ====
     Favorites: the star on each team. Starred teams float to the top under "Favorites", per person (this device: shpc_ccfav_<user>;
     the account: user_prefs cc_fav, the newer list wins). Admins (ccedit on Admin > Permissions) get Edit beside Save all: drag a team
     by its grip into the order everyone sees, tap a team to change its name, numbers (call only / text only), keys to press, emails,
     description and website, add a team or remove one. Saved for everyone in corp_contacts (SHPData.ccSave, supabase/corp-contacts.sql)
     on top of the built-in list, which stays the offline fallback. */
  function arr(a) { return Array.isArray(a) ? a.map(String).filter(Boolean) : []; }
  function norm(x) { x = x || {}; return { n: String(x.n || '').trim(), d: String(x.d || ''), p: String(x.p || ''), w: String(x.w || ''), c: arr(x.c), t: arr(x.t), e: arr(x.e), s: x.s ? 1 : 0, x: x.x ? 1 : 0 }; }
  function sig(x) { return JSON.stringify(norm(x)); }
  function d10(p) { var d = String(p || '').replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; }
  /* a team's vCard */
  function vesc(t) { return String(t).replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\r?\n/g, '\\n'); }
  function vfold(line) {
    var bl = function (c) { return unescape(encodeURIComponent(c)).length; };
    if (bl(line) <= 75) return line;
    var out = [], cur = '', n = 0;
    Array.from(line).forEach(function (ch) { var b = bl(ch); if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += ch; n += b; });
    out.push(cur); return out.join('\r\n ');
  }
  function vcard(name, list, note, url) {
    var L = ['BEGIN:VCARD', 'VERSION:3.0', 'PRODID:-//Smart Home Pros//Contacts//EN', 'N:' + vesc(name) + ';;;;', 'FN:' + vesc(name), 'ORG:Vivint Smart Home', '@PHOTO'];
    if (url) L.push('URL:' + url); if (note) L.push('NOTE:' + vesc(note));
    list.forEach(function (x, i) { var k = 'item' + (i + 1);
      L.push(x[0] === 'tel' ? k + '.TEL;type=' + (/text/i.test(x[2]) ? 'CELL' : 'VOICE') + ':+1' + d10(x[1]) : k + '.EMAIL;type=INTERNET;type=WORK:' + x[1]);
      L.push(k + '.X-ABLabel:' + vesc(x[2])); });
    L.push('END:VCARD'); return L.map(vfold).join('\r\n') + '\r\n';
  }
  function vcOf(d) { var then = d.p ? ', then ' + d.p : '';
    return vcard('Vivint – ' + d.n, d.c.map(function (p) { return ['tel', p, 'Call' + then]; }).concat(d.t.map(function (p) { return ['tel', p, 'Text only']; }), d.e.map(function (m) { return ['email', m, 'Email']; })), d.d, d.w); }
  function allCard() { var l = [];
    DEPTS.forEach(function (d) { var then = d.p ? ', then ' + d.p : '';
      l = l.concat(d.c.map(function (p) { return ['tel', p, d.n + then]; }), d.t.map(function (p) { return ['tel', p, d.n + ' (text only)']; }), d.e.map(function (m) { return ['email', m, d.n]; })); });
    return vcard('Vivint Sales Contacts', l, '', ''); }
  /* the built-in list with the admins' rows laid over it, in their order */
  function build() {
    var by = {}, out = [], cust = {};
    ROWS.forEach(function (r) { if (r && r.id) by[r.id] = r; });
    BASE.forEach(function (b, i) { var r = by[b.f], d;
      if (r) { if (r.hidden || r.del) return; d = norm(r.data); d.o = +r.ord || 0; if (sig(d) !== sig(b)) cust[b.f] = 1; } else { d = norm(b); d.o = i; }
      d.f = b.f; d.i = i; out.push(d); });
    ROWS.forEach(function (r) { if (!r || !r.id || BASEF[r.id] || r.hidden || r.del) return; var d = norm(r.data); d.o = +r.ord || 0; d.f = r.id; d.i = 1e4; cust[r.id] = 1; out.push(d); });
    out.sort(function (a, b) { return a.o - b.o || a.i - b.i; });
    /* x: an admin hid the team from everyone else (Edit shows it dimmed with an eye; nobody else sees it, not even in Save all) */
    ALLD = out; DEPTS = out.filter(function (d) { return !d.x; }); CUST = cust; ALLC = ROWS.length > 0;
    out.forEach(function (d) { if (cust[d.f]) VCF[d.f] = vcOf(d); });
    if (ALLC) VCF[ALL] = allCard();
    /* Recently deleted (removed in the last 30 days; supabase/recently-deleted.sql): newest first */
    var bb = {}; BASE.forEach(function (b) { bb[b.f] = b; });
    TRASH = ROWS.filter(function (r) { return r && r.del && r.del > Date.now() - 30 * 864e5; }).map(function (r) {
      var d = norm(r.data); if (!d.n && bb[r.id]) d = norm(bb[r.id]); d.f = r.id; d.o = +r.ord || 0; d.at = r.del; return d; }).sort(function (a, b) { return b.at - a.at; });
    try { dispatchEvent(new CustomEvent('shpc:contacts', { detail: { list: DEPTS, cust: CUST } })); } catch (e) {}   /* (the Who to call widget in index.html and search read the list from here) */
  }
  function dataOf(d) { var n = norm(d); return { n: n.n, d: n.d, p: n.p, w: n.w, c: n.c, t: n.t, e: n.e, s: n.s, x: n.x }; }
  function rowsPut(rows) { var by = {}; ROWS.forEach(function (r) { by[r.id] = r; }); rows.forEach(function (r) { by[r.id] = { id: r.id, data: r.data, ord: r.ord, hidden: !!r.hidden, del: r.del != null ? r.del : by[r.id] ? by[r.id].del || 0 : 0 }; });
    ROWS = Object.keys(by).map(function (k) { return by[k]; }); }

  /* favorites */
  function favKey() { return 'shpc_ccfav_' + uid(); }
  function favLoad() { var v = lget(favKey(), null); FAV = {}; ((v && v.ids) || []).forEach(function (f) { FAV[f] = 1; }); return v; }
  function favSave() { var v = { t: Date.now(), ids: Object.keys(FAV) }; lput(favKey(), v); if (window.SHPPrefs) SHPPrefs.set('cc_fav', v); }
  function favPull() { if (!window.SHPPrefs || !SHPPrefs.get) return;
    SHPPrefs.get('cc_fav').then(function (r) { var v = r && (r.v || r), mine = lget(favKey(), null);
      if (!v || !Array.isArray(v.ids) || !(+v.t > (+(mine && mine.t) || 0))) return; lput(favKey(), v); favLoad(); corpRender(true); }, function () {}); }

  /* the list: favorites first (with their own heading), then every other team; in Edit, one list in the shared order */
  var gEl = $('.mc-gr'), cce = false, openAt = 0;
  function cssq(s) { return String(s).replace(/["\\]/g, '\\$&'); }
  function copyMode(root) {
    root.querySelectorAll('.mc-sv').forEach(function (b) { b.removeAttribute('href'); b.setAttribute('role', 'button'); b.tabIndex = 0;
      b.querySelector('svg').outerHTML = svg('copy'); b.querySelector('span').textContent = 'Copy'; b.setAttribute('aria-label', 'Copy ' + b.dataset.n + ' details'); });
  }
  function corpRender(flip) {
    var op = gEl.querySelector('.mc-c.open'), opF = op && op.dataset.f, before = flip ? rects() : null;
    if (el.classList.contains('on') && Date.now() - openAt > 700) el.classList.add('mc-rest');   /* (no entry animation for a re-draw) */
    var favs = cce ? [] : DEPTS.filter(function (d) { return FAV[d.f]; }), rest = cce ? ALLD : DEPTS.filter(function (d) { return !FAV[d.f]; }), i = 0;
    var card = function (d) { return cardHtml(d, i++); };
    gEl.innerHTML = (favs.length ? '<h4 class="mc-gh mc-gf">' + svg('star') + 'Favorites</h4>' + favs.map(card).join('') + '<h4 class="mc-gh mc-ga">All teams</h4>' : '') + rest.map(card).join('') +
      (!cce && !DEPTS.length ? '<p class="mc-wait">' + (navigator.onLine === false ? 'The teams load the first time you open this online.' : 'Loading the teams…') + '</p>' : '') +
      (cce ? '<button class="mc-addt" type="button">' + svg('plus') + '<span>Add a team</span></button>' +
        (TRASH.length ? '<button class="mc-trb" type="button">' + svg('trash') + '<span>Recently deleted</span><em>' + TRASH.length + '</em>' + svg('chev') + '</button>' : '') : '');
    cards = [].slice.call(gEl.querySelectorAll('.mc-c'));
    cards.forEach(function (c) { c.querySelectorAll('.mc-a').forEach(function (a) { a.tabIndex = -1; }); });
    if (!realHost) copyMode(gEl);
    smallCorp = DEPTS.length + ' teams'; if (sec === 'corp' && small) small.textContent = smallCorp;
    var sa = el.querySelector('.mc-all'); if (sa && realHost) sa.setAttribute('aria-label', 'Save all ' + DEPTS.reduce(function (n, d) { return n + d.c.length + d.t.length + d.e.length; }, 0) + ' numbers and emails to Contacts as one contact');
    apply();
    if (opF && !cce) { var c = gEl.querySelector('.mc-c[data-f="' + cssq(opF) + '"]'); if (c && !c.hidden) setOpen(c, true); }
    if (before) flipIn(before);
  }
  function rects() { var m = {}; cards.forEach(function (c) { if (!c.hidden) m[c.dataset.f] = c.getBoundingClientRect(); }); return m; }
  function glide(c, dx, dy) {
    if (!dx && !dy) return; c.style.transition = 'none'; c.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0)'; void c.offsetWidth;
    c.style.transition = 'transform .42s cubic-bezier(.2,.8,.2,1)'; c.style.transform = ''; clearTimeout(c._g); c._g = setTimeout(function () { c.style.transition = ''; }, 460);
  }
  function flipIn(m) { if (reduce && reduce.matches) return; cards.forEach(function (c) { var a = m[c.dataset.f]; if (!a || c.hidden) return; var b = c.getBoundingClientRect(); glide(c, a.left - b.left, a.top - b.top); }); }
  /* the group headings follow the search: shown only while both groups have a team on screen */
  var apply0 = apply;
  apply = function () { apply0(); if (el.classList.contains('pc')) return;
    var f = gEl.querySelector('.mc-gf'), a = gEl.querySelector('.mc-ga'); if (!f) return;
    var any = function (fav) { return cards.some(function (c) { return !c.hidden && c.classList.contains('fav') === fav; }); }, hf = any(true);
    f.hidden = !hf; a.hidden = !(hf && any(false)); };
  inp.removeEventListener('input', apply0); inp.addEventListener('input', apply);

  gEl.addEventListener('click', function (e) {
    var b = e.target.closest('.mc-fav'); if (!b || cce) return; e.stopPropagation();
    var f = b.closest('.mc-c').dataset.f, on = !FAV[f]; if (on) FAV[f] = 1; else delete FAV[f];
    favSave(); corpRender(true);
    var nb = gEl.querySelector('.mc-c[data-f="' + cssq(f) + '"] .mc-fav'); if (nb) { nb.classList.add('pop'); nb.focus({ preventScroll: true }); }
    toast(on ? 'Added to favorites' : 'Removed from favorites');
  });

  /* ---- admin Edit: the button, the hint, tap a team to edit it ---- */
  IC.pen = '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>';
  IC.grip = '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>';
  var edB = document.createElement('button'); edB.type = 'button'; edB.className = 'mc-ed'; edB.setAttribute('aria-pressed', 'false');
  edB.innerHTML = svg('pen') + '<span>Edit</span>'; edB.setAttribute('aria-label', 'Edit corporate contacts');
  $('.mc-top').insertBefore(edB, $('.mc-x'));
  var hint = document.createElement('p'); hint.className = 'mc-eh';
  hint.innerHTML = '<i>' + svg('grip') + '</i><span>Drag a team by its dots to move it, tap the eye to hide it from everyone else, tap a team to edit it.</span>';
  $('.mc-hd').appendChild(hint);
  function canEdit() { var D = window.SHPData; return !!(D && D.ccEdit && D.ccEdit()); }
  function edOk() { var ok = canEdit(); el.classList.toggle('cce-ok', ok); if (cce && !ok) setCce(false); }
  function setCce(on) {
    if (on === cce) return; cce = on; el.classList.toggle('cce', on);
    edB.querySelector('span').textContent = on ? 'Done' : 'Edit'; edB.setAttribute('aria-pressed', String(on));
    edB.querySelector('svg').outerHTML = svg(on ? 'ok' : 'pen');
    if (on) { inp.value = ''; filt = ''; segs.forEach(function (o) { o.setAttribute('aria-selected', String(!o.dataset.f)); }); thumb(); }
    corpRender(false); ls.scrollTop = 0;
  }
  edB.addEventListener('click', function () { if (!cce && !canEdit()) return; setCce(!cce); });
  secEl.addEventListener('click', function () { if (sec !== 'corp') setCce(false); });
  gEl.addEventListener('click', function (e) {
    if (!cce) return;
    if (e.target.closest('.mc-addt')) { e.stopPropagation(); ccEdit(null); return; }
    if (e.target.closest('.mc-trb')) { e.stopPropagation(); trOpen(); return; }
    var ey = e.target.closest('.mc-eye'); if (ey) { e.stopPropagation(); e.preventDefault(); ccHide(ey.closest('.mc-c').dataset.f); return; }
    var c = e.target.closest('.mc-c'); if (!c) return;
    e.stopPropagation(); e.preventDefault(); if (e.target.closest('.mc-grip') || Date.now() - dragAt < 350) return;
    ccEdit(c.dataset.f);
  }, true);

  /* ---- drag to reorder (Edit only): the card follows the finger, the others glide out of its way; saved for everyone on release ---- */
  var drag = null, dragAt = 0;
  function slot(c, G) { return { x: G.left + c.offsetLeft, y: G.top + c.offsetTop, w: c.offsetWidth, h: c.offsetHeight }; }   /* (layout spot: offsets ignore the glide) */
  function place() { var c = drag.c, s = slot(c, gEl.getBoundingClientRect()); c.style.transform = 'translate3d(' + (drag.x - drag.ox - s.x) + 'px,' + (drag.y - drag.oy - s.y) + 'px,0) scale(1.03)'; }
  function hit() {
    var G = gEl.getBoundingClientRect(), best = null;
    cards.forEach(function (o) { if (o === drag.c || o.hidden) return; var s = slot(o, G), mx = s.w * .15, my = s.h * .2;
      if (drag.x > s.x + mx && drag.x < s.x + s.w - mx && drag.y > s.y + my && drag.y < s.y + s.h - my) best = o; });
    if (!best) return;
    var was = {}; cards.forEach(function (o) { if (o !== drag.c) was[o.dataset.f] = o.getBoundingClientRect(); });
    if (cards.indexOf(drag.c) < cards.indexOf(best)) best.after(drag.c); else best.before(drag.c);
    cards = [].slice.call(gEl.querySelectorAll('.mc-c'));
    if (!(reduce && reduce.matches)) { var G2 = gEl.getBoundingClientRect(); cards.forEach(function (o) { var a = was[o.dataset.f]; if (!a) return; var s = slot(o, G2); glide(o, a.left - s.x, a.top - s.y); }); }
    if (navigator.vibrate) try { navigator.vibrate(8); } catch (x) {}
  }
  function loop() {
    if (!drag) return; var L = ls.getBoundingClientRect(), edge = 80, v = 0;
    if (drag.y < L.top + edge) v = -(L.top + edge - drag.y) / 5; else if (drag.y > L.bottom - edge) v = (drag.y - (L.bottom - edge)) / 5;
    if (v) { var t0 = ls.scrollTop; ls.scrollTop += Math.max(-22, Math.min(22, v)); if (ls.scrollTop !== t0) { hit(); place(); } }
    drag.raf = requestAnimationFrame(loop);
  }
  gEl.addEventListener('pointerdown', function (e) {
    var g = e.target.closest('.mc-grip'); if (!g || !cce || drag || (e.button && e.button !== 0)) return;
    e.preventDefault(); var c = g.closest('.mc-c'), r = c.getBoundingClientRect();
    drag = { c: c, id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top, x: e.clientX, y: e.clientY, from: cards.map(function (o) { return o.dataset.f; }).join('|') };
    try { gEl.setPointerCapture(e.pointerId); } catch (x) {}   /* (on the list, not the grip: the card moves in the page while dragged, which would drop a grip's capture) */
    clearTimeout(c._g); c.style.transition = 'none'; c.classList.add('drag'); gEl.classList.add('dragging'); place(); loop();
  });
  gEl.addEventListener('pointermove', function (e) { if (!drag || e.pointerId !== drag.id) return; e.preventDefault(); drag.x = e.clientX; drag.y = e.clientY; hit(); place(); });
  function dragEnd(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return; var c = drag.c, from = drag.from; cancelAnimationFrame(drag.raf); drag = null; dragAt = Date.now();
    var s = slot(c, gEl.getBoundingClientRect()), r = c.getBoundingClientRect();
    c.classList.remove('drag'); gEl.classList.remove('dragging'); c.style.transform = ''; glide(c, r.left - s.x, r.top - s.y);
    var ids = cards.map(function (o) { return o.dataset.f; }); if (ids.join('|') !== from) saveOrder(ids);
  }
  gEl.addEventListener('pointerup', dragEnd); gEl.addEventListener('pointercancel', dragEnd); gEl.addEventListener('lostpointercapture', dragEnd);
  function saveOrder(ids) {
    var D = window.SHPData, old = ROWS.slice(), by = {}; ALLD.forEach(function (d) { by[d.f] = d; });
    var rows = ids.filter(function (f) { return by[f]; }).map(function (f, i) { return { id: f, data: dataOf(by[f]), ord: i, hidden: false }; });
    rowsPut(rows); build();
    if (!D || !D.ccSave) { toast('Sign in to save the order'); return; }
    D.ccSave(rows).then(function () { toast('New order saved for everyone'); }, function (e) {
      ROWS = old; build(); corpRender(true); toast(D.say(e, 'Couldn’t save the order')); });
  }

  /* hide / show a team for everyone else (the eye on each card in Edit) */
  function ccHide(f) {
    var D = window.SHPData, d = ALLD.filter(function (x) { return x.f === f; })[0]; if (!d || !D || !D.ccSave) return;
    var data = dataOf(d); data.x = d.x ? 0 : 1; var row = { id: f, data: data, ord: d.o, hidden: false }, old = ROWS.slice();
    rowsPut([row]); build(); corpRender(false); toast(data.x ? 'Hidden from everyone else' : 'Showing to everyone');
    D.ccSave([row]).then(null, function (e) { ROWS = old; build(); corpRender(false); toast(D.say(e, 'Couldn’t save')); });
  }

  /* ---- the team form (Edit > tap a team, or Add a team) ---- */
  var ce = layer('cc-ed', 'Edit team',
    '<label class="pc-fl"><span>Name</span><input name="n" type="text" autocomplete="off" autocapitalize="words" maxlength="80" enterkeyhint="next"></label>' +
    '<label class="pc-fl"><span>What they help with</span><textarea name="d" rows="3" maxlength="600" placeholder="What reps contact this team for"></textarea></label>' +
    '<div class="pc-fl"><span>Phone numbers</span><div class="cc-ls cc-nums"></div><button class="cc-addl" type="button" data-add="num">' + svg('plus') + '<span>Add a number</span></button></div>' +
    '<label class="pc-fl"><span>After dialing, press</span><input name="p" type="text" inputmode="text" autocomplete="off" maxlength="40" placeholder="For example 1, 3, 1"></label>' +
    '<div class="pc-fl"><span>Emails</span><div class="cc-ls cc-mails"></div><button class="cc-addl" type="button" data-add="mail">' + svg('plus') + '<span>Add an email</span></button></div>' +
    '<label class="pc-fl"><span>Website</span><input name="w" type="url" inputmode="url" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="300" placeholder="Optional"></label>' +
    '<button class="cc-vis" type="button" role="switch" aria-checked="true"><span><b>Show to everyone</b><small>Off: only admins see this team, in Edit</small></span><i></i></button>' +
    '<p class="pc-err" role="alert" hidden></p><button class="pc-del" type="button">' + svg('trash') + '<span>Delete team</span></button>',
    '<button class="pc-save" type="button">Save</button>');
  var CE = {}; ['n', 'd', 'p', 'w'].forEach(function (k) { CE[k] = ce.querySelector('[name="' + k + '"]'); });
  var nums = ce.querySelector('.cc-nums'), mails = ce.querySelector('.cc-mails'), ceSaveB = ce.querySelector('.pc-save'), ceDel = ce.querySelector('.pc-del');
  var ceF = null, ceArm = 0, ceBusy = 0, ceX = 0, ceVis = ce.querySelector('.cc-vis');
  function visSet(x) { ceX = x ? 1 : 0; ceVis.setAttribute('aria-checked', String(!ceX)); }
  ceVis.addEventListener('click', function () { visSet(!ceX); });
  function ceErr(m, focus) { var p = ce.querySelector('.pc-err'); p.textContent = m || ''; p.hidden = !m; if (focus) focus.focus(); return false; }
  function rmB(what) { return '<button class="cc-rm" type="button" aria-label="Remove this ' + what + '">' + svg('x') + '</button>'; }
  function addNum(v, t) {
    var r = document.createElement('div'); r.className = 'cc-row cc-num'; r.dataset.t = t || 'c';
    r.innerHTML = '<input type="tel" inputmode="tel" autocomplete="off" maxlength="20" placeholder="(555) 555-0100" aria-label="Phone number">' +
      '<div class="cc-ty" role="radiogroup" aria-label="This number is"><button type="button" role="radio" data-t="c">' + svg('phone') + 'Call only</button><button type="button" role="radio" data-t="t">' + svg('text') + 'Text only</button></div>' + rmB('number');
    r.querySelector('input').value = v || ''; nums.appendChild(r); numTy(r); return r;
  }
  function numTy(r) { r.querySelectorAll('.cc-ty button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.t === r.dataset.t)); }); }
  function addMail(v) {
    var r = document.createElement('div'); r.className = 'cc-row cc-mail';
    r.innerHTML = '<input type="email" inputmode="email" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200" placeholder="team@example.com" aria-label="Email">' + rmB('email');
    r.querySelector('input').value = v || ''; mails.appendChild(r); return r;
  }
  ce.addEventListener('click', function (e) {
    var t = e.target.closest('.cc-ty button'); if (t) { var r = t.closest('.cc-row'); r.dataset.t = t.dataset.t; numTy(r); return; }
    var x = e.target.closest('.cc-rm'); if (x) { var row = x.closest('.cc-row'), box = row.parentNode; row.remove(); if (!box.children.length) (box === nums ? addNum('', 'c') : addMail('')); return; }
    var a = e.target.closest('.cc-addl'); if (a) { var n = a.dataset.add === 'num' ? addNum('', 'c') : addMail(''); n.querySelector('input').focus(); }
  });
  function ccEdit(f) {
    var d = f ? ALLD.filter(function (x) { return x.f === f; })[0] : null; ceF = d ? d.f : null;
    CE.n.value = d ? d.n : ''; CE.d.value = d ? d.d : ''; CE.p.value = d ? d.p : ''; CE.w.value = d ? d.w : '';
    nums.innerHTML = ''; mails.innerHTML = '';
    if (d) { d.c.forEach(function (p) { addNum(showPh(p), 'c'); }); d.t.forEach(function (p) { addNum(showPh(p), 't'); }); d.e.forEach(function (m) { addMail(m); }); }
    if (!nums.children.length) addNum('', 'c'); if (!mails.children.length) addMail(''); visSet(d ? d.x : 0);
    var ttl = d ? d.n : 'New team'; ce.querySelector('h2').textContent = ttl; ce.setAttribute('aria-label', ttl);
    ceDel.hidden = !d; ceArm = 0; ceDel.classList.remove('arm'); ceDel.querySelector('span').textContent = 'Delete team'; ceErr('');
    ceBase = ceRaw(); ceAsk = 0; pcLay(ce);
  }
  /* a team with changes not saved yet: leaving asks once, in the title (true = stay) */
  var ceBase = '', ceAsk = 0;
  function ceRaw() { return JSON.stringify([ceX, [].map.call(ce.querySelectorAll('input, textarea'), function (i) { return i.value; }), [].map.call(nums.children, function (r) { return r.dataset.t; })]); }
  function ceKeep() {
    if (layOn !== ce || ceAsk || ceRaw() === ceBase) return false;
    var h = ce.querySelector('h2'), t = h.textContent; h.textContent = 'Tap again to discard'; h.classList.add('ask');
    ceAsk = setTimeout(function () { ceAsk = 0; h.textContent = t; h.classList.remove('ask'); }, 3000); return true;
  }
  function ceVals() {
    var v = { n: CE.n.value.trim().replace(/\s+/g, ' '), d: CE.d.value.trim(), p: CE.p.value.trim(), w: CE.w.value.trim(), c: [], t: [], e: [], s: 0 }, bad = null, badM = null;
    nums.querySelectorAll('.cc-row').forEach(function (r) { var i = r.querySelector('input'), x = d10(i.value); if (!x) return; if (x.length !== 10) { bad = bad || i; return; }
      var l = r.dataset.t === 't' ? v.t : v.c; if (l.indexOf(x) < 0) l.push(x); });
    mails.querySelectorAll('.cc-row input').forEach(function (i) { var m = i.value.trim(); if (!m) return; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { badM = badM || i; return; } if (v.e.indexOf(m) < 0) v.e.push(m); });
    if (v.w && !/^https?:\/\//i.test(v.w)) v.w = 'https://' + v.w;
    return { v: v, bad: bad, badM: badM };
  }
  function ceBusySet(on, label) { ceBusy = on; ceSaveB.disabled = !!on; ceSaveB.textContent = on && label ? label : 'Save'; ceDel.disabled = !!on; }
  ceSaveB.addEventListener('click', function () {
    if (ceBusy) return; var D = window.SHPData, r = ceVals(), v = r.v; ceErr('');
    if (!v.n) return ceErr('Add the team’s name.', CE.n);
    if (r.bad) return ceErr('Phone numbers need 10 digits.', r.bad);
    if (r.badM) return ceErr('That email doesn’t look right.', r.badM);
    if (v.w && !/^https?:\/\/[^\s/.]+\.[^\s]+$/i.test(v.w)) return ceErr('That website doesn’t look right.', CE.w);
    if (!v.c.length && !v.t.length && !v.e.length && !v.w) return ceErr('Add a phone number, email or website.');
    if (!D || !D.ccSave || !canEdit()) return ceErr('Only admins can edit corporate contacts.');
    var old = ceF ? ALLD.filter(function (x) { return x.f === ceF; })[0] : null; v.s = old ? old.s : 0; v.x = ceX;
    if (old && sig(v) === sig(old)) { pcLay(null); return; }
    var row = { id: ceF || 'x-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data: v, ord: old ? old.o : ALLD.reduce(function (m, d) { return Math.max(m, d.o); }, -1) + 1, hidden: false };
    ceBusySet(1, 'Saving…');
    D.ccSave([row]).then(function () {
      rowsPut([row]); build(); corpRender(true); pcLay(null); toast(old ? 'Saved for everyone' : 'Team added for everyone');
      if (!old) setTimeout(function () { var c = gEl.querySelector('.mc-c[data-f="' + cssq(row.id) + '"]'); if (c) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 420);
    }, function (e) { ceErr(D.say(e, 'Couldn’t save')); }).then(function () { ceBusySet(0); });
  });
  ceDel.addEventListener('click', function () {
    if (!ceF || ceBusy) return; var b = ceDel, D = window.SHPData;
    if (!ceArm) { ceArm = 1; b.classList.add('arm'); b.querySelector('span').textContent = 'Tap again to delete'; clearTimeout(b._t);
      b._t = setTimeout(function () { ceArm = 0; b.classList.remove('arm'); b.querySelector('span').textContent = 'Delete team'; }, 3000); return; }
    var old = ALLD.filter(function (x) { return x.f === ceF; })[0]; if (!old || !D || !D.ccTrash) return;
    var row = { id: old.f, data: dataOf(old), ord: old.o, hidden: false, del: Date.now() };
    ceBusySet(1); clearTimeout(b._t);
    /* to Recently deleted: restorable for 30 days, then erased (the nightly clean-up, supabase/recently-deleted.sql) */
    D.ccTrash(row, true).then(function () { rowsPut([row]); build(); corpRender(true); pcLay(null); toast('Deleted · in Recently deleted for 30 days'); },
      function (e) { ceErr(D.say(e, 'Couldn’t delete it')); }).then(function () { ceBusySet(0); ceArm = 0; b.classList.remove('arm'); b.querySelector('span').textContent = 'Delete team'; });
  });
  ce.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); var all = [].slice.call(ce.querySelectorAll('input, textarea')), i = all.indexOf(e.target); if (all[i + 1]) all[i + 1].focus(); else e.target.blur(); } });

  /* ---- Recently deleted (Edit > Recently deleted): what admins removed in the last 30 days, with Restore ---- */
  IC.restore = '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>';
  var tr = layer('cc-tr', 'Recently deleted', '<p class="mc-trn">Deleted teams stay here for 30 days, then they’re gone for good.</p><div class="mc-trl"></div>');
  tr.querySelector('.pc-bk span').textContent = 'Back';
  function trDays(at) { var n = Math.max(1, Math.ceil((at + 30 * 864e5 - Date.now()) / 864e5)); return n === 1 ? '1 day left' : n + ' days left'; }
  function trPaint() {
    var l = tr.querySelector('.mc-trl');
    l.innerHTML = TRASH.length ? TRASH.map(function (d) { return '<div class="mc-tri" data-f="' + esc(d.f) + '"><span class="mc-tric" aria-hidden="true">' + svg('trash') + '</span><span class="mc-trt"><b>' + esc(d.n || 'Team') + '</b><small>' + esc(trDays(d.at)) + '</small></span>' +
      '<button class="mc-trr" type="button" aria-label="' + esc('Restore ' + (d.n || 'team')) + '">' + svg('restore') + '<span>Restore</span></button></div>'; }).join('')
      : '<p class="mc-tre">' + svg('trash') + '<span>Nothing deleted in the last 30 days</span></p>';
  }
  function trOpen() { trPaint(); pcLay(tr); }
  tr.addEventListener('click', function (e) {
    var b = e.target.closest('.mc-trr'); if (!b || b.disabled) return; var D = window.SHPData, f = b.closest('.mc-tri').dataset.f, d = TRASH.filter(function (x) { return x.f === f; })[0]; if (!d || !D || !D.ccTrash) return;
    b.disabled = true; b.querySelector('span').textContent = 'Restoring…';
    D.ccTrash({ id: f, data: dataOf(d), ord: d.o }, false).then(function () {
      ROWS.forEach(function (r) { if (r.id === f) { r.del = 0; r.hidden = false; } }); build(); corpRender(false); trPaint(); toast('Restored for everyone');
      if (!TRASH.length) setTimeout(function () { if (layOn === tr) pcLay(null); }, 500); },
      function (x) { b.disabled = false; b.querySelector('span').textContent = 'Restore'; toast(D.say(x, 'Couldn’t restore it')); });
  });

  /* each time the sheet opens: who may edit, this person's favorites, then the latest list from the server */
  function corpOpened() {
    openAt = Date.now(); el.classList.remove('mc-rest');
    var was = Object.keys(FAV).sort().join('|'), wasCce = cce; favLoad(); cce = false; el.classList.remove('cce'); edB.querySelector('span').textContent = 'Edit'; edB.setAttribute('aria-pressed', 'false'); edB.querySelector('svg').outerHTML = svg('pen');
    edOk(); if (wasCce || Object.keys(FAV).sort().join('|') !== was) corpRender(false);
    favPull();
    corpPull();
  }
  /* the list lives in the account, not in the app's files: the latest comes down when the sheet opens and soon after the page loads
     (only the rows that changed, SHPData.corpContacts), so it is on the device before the first offline day. 'shp:cc' tells the
     Dashboard's Who to call and search that it arrived. */
  function corpPull() {
    var D = window.SHPData; if (!D || !D.corpContacts) return;
    D.corpContacts().then(function (l) { if (!l || JSON.stringify(l) === JSON.stringify(ROWS)) return; ROWS = l; build(); if (!drag && layOn !== ce) corpRender(true); if (layOn === tr) trPaint();
      try { dispatchEvent(new Event('shp:cc')); } catch (e) {} }, function () {});
  }
  corpRender(false);
  var pulls = 0, pullT = setInterval(function () { if (++pulls > 5 || ROWS.length) clearInterval(pullT); if (!ROWS.length || pulls === 1) corpPull(); }, 2500);
  addEventListener('online', function () { if (!ROWS.length) corpPull(); });
  window.shpcContacts.teams = function () { return DEPTS; };

  setSec(localStorage.getItem('shpc_pcsec') || 'corp', true);
  window.shpcContacts.section = function (k) { setSec(k); };
  window.shpcContacts.sync = pcSync;
  if (reduce && reduce.matches) el.classList.add('rm');
})();
