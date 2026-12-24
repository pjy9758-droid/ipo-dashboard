# DART 연결만 재기 (키 없이). 서버마다 다른지 본다
echo "지역 $(curl -s -m 3 -H Metadata:true 'http://169.254.169.254/metadata/instance/compute/location?api-version=2021-02-01&format=text')"
echo "주소 $(getent ahosts opendart.fss.or.kr | awk '{print $1}' | sort -u | tr '\n' ' ')"
U='https://opendart.fss.or.kr/api/list.json?crtfc_key=0&page_count=1'
for i in 1 2 3 4 5 6; do curl -s -o /dev/null --connect-timeout 12 -m 14 -w "연결 %{time_connect} 보안 %{time_appconnect} 끝 %{time_total} 상태 %{http_code} 오류 %{exitcode}\n" "$U"; done
curl -s -o /dev/null --connect-timeout 8 -w "연결 유지 %{time_connect} 끝 %{time_total}\n" "$U" "$U" "$U" -o /dev/null -o /dev/null
curl -s -o /dev/null --connect-timeout 8 -m 10 -w "KIND 연결 %{time_connect} 상태 %{http_code}\n" https://kind.krx.co.kr/
