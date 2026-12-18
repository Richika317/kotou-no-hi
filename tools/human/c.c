// gcc -O3 -march=native -ffast-math -shared -fPIC c.c -o out/c.so
#include <math.h>
#include <stdlib.h>
// 各点の、まわりの物によるかげり
void ao(const float*P,const float*N,int n,const float*V,const int*T,int m,int R,float maxd,float*o){
  float*B=malloc(m*4*sizeof(float));for(int t=0;t<m;t++){float c[3]={0,0,0},r=0;for(int k=0;k<3;k++)for(int a=0;a<3;a++)c[a]+=V[T[t*3+k]*3+a]/3;for(int k=0;k<3;k++){float d=0;for(int a=0;a<3;a++){float q=V[T[t*3+k]*3+a]-c[a];d+=q*q;}if(d>r)r=d;}B[t*4]=c[0];B[t*4+1]=c[1];B[t*4+2]=c[2];B[t*4+3]=sqrtf(r);}
  int*L=malloc(m*sizeof(int));
  for(int i=0;i<n;i++){const float*p=P+i*3,*q=N+i*3;float O[3]={p[0]+q[0]*.015f,p[1]+q[1]*.015f,p[2]+q[2]*.015f};int l=0;for(int t=0;t<m;t++){float dx=B[t*4]-O[0],dy=B[t*4+1]-O[1],dz=B[t*4+2]-O[2],r=B[t*4+3]+maxd;if(dx*dx+dy*dy+dz*dz<r*r&&dx*q[0]+dy*q[1]+dz*q[2]>-B[t*4+3])L[l++]=t;}
    float u[3]={fabsf(q[0])<.8f?1:0,fabsf(q[0])<.8f?0:1,0},w[3];float d=u[0]*q[0]+u[1]*q[1];for(int a=0;a<3;a++)u[a]-=d*q[a];d=1/sqrtf(u[0]*u[0]+u[1]*u[1]+u[2]*u[2]);for(int a=0;a<3;a++)u[a]*=d;w[0]=q[1]*u[2]-q[2]*u[1];w[1]=q[2]*u[0]-q[0]*u[2];w[2]=q[0]*u[1]-q[1]*u[0];
    float s=0;for(int j=0;j<R;j++){float r2=(j+.5f)/R,r=sqrtf(r2),a=j*2.39996f,x=r*cosf(a),y=r*sinf(a),z=sqrtf(1-r2);float D[3];for(int k=0;k<3;k++)D[k]=u[k]*x+w[k]*y+q[k]*z;float best=maxd;
      for(int e=0;e<l;e++){const int*t=T+L[e]*3;const float*A=V+t[0]*3,*b=V+t[1]*3,*c=V+t[2]*3;float e1[3],e2[3],h[3],S[3],qv[3];for(int k=0;k<3;k++){e1[k]=b[k]-A[k];e2[k]=c[k]-A[k];S[k]=O[k]-A[k];}h[0]=D[1]*e2[2]-D[2]*e2[1];h[1]=D[2]*e2[0]-D[0]*e2[2];h[2]=D[0]*e2[1]-D[1]*e2[0];float de=e1[0]*h[0]+e1[1]*h[1]+e1[2]*h[2];if(fabsf(de)<1e-9f)continue;float f=1/de,uu=f*(S[0]*h[0]+S[1]*h[1]+S[2]*h[2]);if(uu<0||uu>1)continue;qv[0]=S[1]*e1[2]-S[2]*e1[1];qv[1]=S[2]*e1[0]-S[0]*e1[2];qv[2]=S[0]*e1[1]-S[1]*e1[0];float v=f*(D[0]*qv[0]+D[1]*qv[1]+D[2]*qv[2]);if(v<0||uu+v>1)continue;float g=f*(e2[0]*qv[0]+e2[1]*qv[1]+e2[2]*qv[2]);if(g>.002f&&g<best)best=g;}
      s+=best/maxd;}o[i]=s/R;}free(B);free(L);}
// uv の上に、点ごとの値 C 個を塗る
void ras(const float*U,const float*A,int C,const int*T,int m,int S,float*o,unsigned char*M){for(int t=0;t<m;t++){const int*q=T+t*3;float x0=U[q[0]*2]*S,y0=(1-U[q[0]*2+1])*S,x1=U[q[1]*2]*S,y1=(1-U[q[1]*2+1])*S,x2=U[q[2]*2]*S,y2=(1-U[q[2]*2+1])*S,d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0);if(fabsf(d)<1e-9f)continue;int X0=floorf(fminf(x0,fminf(x1,x2)))-1,X1=ceilf(fmaxf(x0,fmaxf(x1,x2)))+1,Y0=floorf(fminf(y0,fminf(y1,y2)))-1,Y1=ceilf(fmaxf(y0,fmaxf(y1,y2)))+1;for(int y=Y0<0?0:Y0;y<=Y1&&y<S;y++)for(int x=X0<0?0:X0;x<=X1&&x<S;x++){float px=x+.5f,py=y+.5f,b=((px-x0)*(y2-y0)-(x2-x0)*(py-y0))/d,c=((x1-x0)*(py-y0)-(px-x0)*(y1-y0))/d,a=1-b-c;float e=-.02f;if(a<e||b<e||c<e)continue;int k=y*S+x;M[k]=1;for(int i=0;i<C;i++)o[k*C+i]=a*A[q[0]*C+i]+b*A[q[1]*C+i]+c*A[q[2]*C+i];}}}
