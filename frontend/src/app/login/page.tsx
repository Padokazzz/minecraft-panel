'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import './login.css';
import { ThemeMenu } from '@/components/theme-menu';
import { Valley } from '@/components/valley';
import { apiClient } from '@/lib/api';
import { toast } from 'sonner';

import { Loader2 } from 'lucide-react';

export default function LoginPage() {
    const [formData, setFormData] = useState({
        username: '',
        password: ''
    })
    const [isLoading, setIsLoading] = useState(false);
    const router = useRouter();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);

        try {
            const response = await apiClient.login(formData);

            if(response.success) {

                router.push('/dashboard');
            }else{
                toast.error('Falha no login. Verifique suas credenciais.');
            }
        } catch (error) {
            toast.error(error instanceof Error && error.message === 'HTTP 401' ? 'Usuário ou senha incorretos.' : 'Não foi possível conectar ao painel.');
        } finally {
            setIsLoading(false);
        }

    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    return (
        <main className="sign-in">
          <section>
            <header>
              <Valley />
              <ThemeMenu />
              <div className="wordmark">Bedrock</div>
            </header>
            <div className="credentials">
              <h1>Entrar no painel</h1>
                    <form onSubmit={handleSubmit} className='space-y-4'>
                        <div className='space-y-2'>
                            <Label htmlFor="username" className="text-sm">Usuário</Label>
                            <Input
                                id="username"
                                name="username"
                                type="text"
                                value={formData.username}
                                onChange={handleChange}
                                required
                                className="h-11"
                                autoComplete="username"
                            />
                        </div>
                        <div className='space-y-2'>
                            <Label htmlFor="password" className="text-sm">Senha</Label>
                            <Input
                                id="password"
                                name="password"
                                type="password"
                                value={formData.password}
                                onChange={handleChange}
                                required
                                className="h-11"
                                autoComplete="current-password"
                            />
                        </div>
                        <Button type="submit"
                        className='w-full h-11 action-button text-base font-medium'
                        disabled={isLoading}>
                            {isLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                    Entrando...
                                </>
                            ) : 'Entrar'}
                        </Button>
                    </form>
            </div>
          </section>
        </main>
    );
}
