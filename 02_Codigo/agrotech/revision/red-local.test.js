'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ipsPrivadas, elegirIp } = require('./iniciar.js');

const v4 = (address) => [{ family: 'IPv4', internal: false, address }];

test('en Linux se elige la Wi-Fi y se descartan los puentes de Docker y las redes virtuales', () => {
  const interfaces = {
    lo: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }],
    'br-3f2a9c1d0e4b': v4('172.18.0.1'),
    docker0: v4('172.17.0.1'),
    veth12ab34c: v4('172.19.0.1'),
    virbr0: v4('192.168.122.1'),
    tun0: v4('10.8.0.2'),
    wg0: v4('10.9.0.2'),
    enp3s0: v4('192.168.1.20'),
    wlp2s0: v4('192.168.1.30'),
  };
  assert.deepEqual(ipsPrivadas(interfaces).map((c) => c.nombre), ['wlp2s0', 'enp3s0']);
  assert.equal(elegirIp(null, interfaces).ip, '192.168.1.30');
});

test('en Windows se mantiene la elección de la Wi-Fi frente al cable y los adaptadores virtuales', () => {
  const interfaces = {
    'vEthernet (WSL)': v4('172.20.0.1'),
    Ethernet: v4('192.168.1.40'),
    'Wi-Fi': v4('192.168.1.50'),
  };
  assert.deepEqual(ipsPrivadas(interfaces).map((c) => c.nombre), ['Wi-Fi', 'Ethernet']);
});
