import { RiskAssessmentController } from './risk-assessment.controller';

describe('RiskAssessmentController', () => {
  it('calls global forecast with normalized horizon days', async () => {
    const service = {
      getGlobalForecast: jest.fn().mockResolvedValue({ forecast_id: 'fc_test' })
    } as any;

    const controller = new RiskAssessmentController(service);

    await controller.getGlobalForecast('15');
    expect(service.getGlobalForecast).toHaveBeenCalledWith(15);

    await controller.getGlobalForecast(undefined);
    expect(service.getGlobalForecast).toHaveBeenCalledWith(30);

    await controller.getGlobalForecast('invalid');
    expect(service.getGlobalForecast).toHaveBeenCalledWith(30);
  });
});
